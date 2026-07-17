"""Redis-backed Conversation Memory Service.

Provides persistent, session-scoped conversation memory using Redis.
Falls back to in-memory dict storage when Redis is unavailable.

Each user session can hold multiple named chats (like ChatGPT's chat
history sidebar). A "chat list" per session tracks chat metadata
(id, title, timestamps); each chat's messages are stored separately.
"""

import json
import logging
import threading
import time
import uuid
from typing import Dict, List, Optional

import redis
from redis import Redis as RedisClient

from app.config import AppConfig

logger = logging.getLogger(__name__)

MAX_TITLE_LEN = 48


class MemoryService:
    """Manages conversation memory with Redis primary and in-memory fallback.

    Uses Redis for persistence. If Redis is unreachable, conversations
    are stored in-memory so the bot still remembers within the same process.
    """

    def __init__(self) -> None:
        """Initialize the Redis connection with in-memory fallback."""
        self.config = AppConfig
        self._client: Optional[RedisClient] = None
        self._fallback: Dict[str, List[Dict[str, str]]] = {}
        self._chatlist_fallback: Dict[str, List[Dict[str, str]]] = {}
        self._lock = threading.Lock()
        self._redis_available = False
        self._connect()

    def _connect(self) -> None:
        """Establish connection to Redis server."""
        try:
            connection_params = {
                'host': self.config.REDIS_HOST,
                'port': self.config.REDIS_PORT,
                'decode_responses': True,
            }

            if self.config.REDIS_USERNAME:
                connection_params['username'] = self.config.REDIS_USERNAME
            if self.config.REDIS_PASSWORD:
                connection_params['password'] = self.config.REDIS_PASSWORD
            if self.config.REDIS_SSL:
                connection_params['ssl'] = True

            self._client = redis.Redis(**connection_params)
            self._client.ping()
            self._redis_available = True
            logger.info("Connected to Redis at %s:%s",
                        self.config.REDIS_HOST, self.config.REDIS_PORT)
        except Exception as exc:
            logger.warning("Redis unavailable, using in-memory fallback: %s", exc)
            self._client = None
            self._redis_available = False

    @property
    def client(self) -> Optional[RedisClient]:
        """Get the Redis client."""
        return self._client

    # ------------------------------------------------------------------ #
    #  Key helpers                                                        #
    # ------------------------------------------------------------------ #

    def _get_session_key(self, session_id: str, chat_id: str) -> str:
        """Generate the Redis key for a given session + chat."""
        return f"agri_bot:conversation:{session_id}:{chat_id}"

    def _get_chatlist_key(self, session_id: str) -> str:
        """Generate the Redis key for a session's chat list."""
        return f"agri_bot:chatlist:{session_id}"

    # ------------------------------------------------------------------ #
    #  Chat list management                                              #
    # ------------------------------------------------------------------ #

    def list_chats(self, session_id: str) -> List[Dict[str, str]]:
        """Return all chats for a session, most recently updated first."""
        chats: List[Dict[str, str]] = []

        if self._redis_available and self._client is not None:
            try:
                raw = self._client.get(self._get_chatlist_key(session_id))
                chats = json.loads(raw) if raw else []
            except Exception as exc:
                logger.error("Redis read error (chatlist) [%s]: %s", session_id, exc)
                chats = []

        if not chats:
            with self._lock:
                chats = list(self._chatlist_fallback.get(session_id, []))

        return sorted(chats, key=lambda c: c.get('updated_at', 0), reverse=True)

    def _save_chatlist(self, session_id: str, chats: List[Dict[str, str]]) -> None:
        """Persist the chat list for a session (Redis + in-memory)."""
        with self._lock:
            self._chatlist_fallback[session_id] = chats

        if self._redis_available and self._client is not None:
            try:
                key = self._get_chatlist_key(session_id)
                self._client.set(key, json.dumps(chats))
                self._client.expire(key, self.config.REDIS_SESSION_TTL)
            except Exception as exc:
                logger.error("Redis write error (chatlist) [%s]: %s", session_id, exc)

    def create_chat(self, session_id: str, title: str = "New chat") -> str:
        """Create a new empty chat for a session and return its id."""
        chat_id = uuid.uuid4().hex[:12]
        now = time.time()
        chats = self.list_chats(session_id)
        chats.append({
            'id': chat_id,
            'title': title,
            'created_at': now,
            'updated_at': now,
        })
        self._save_chatlist(session_id, chats)
        return chat_id

    def touch_chat(self, session_id: str, chat_id: str, title: Optional[str] = None) -> None:
        """Update a chat's `updated_at` timestamp, creating it if missing.

        If `title` is given and the chat's title is still the default
        placeholder, the title is set from the first user message.
        """
        chats = self.list_chats(session_id)
        found = False
        for chat in chats:
            if chat['id'] == chat_id:
                chat['updated_at'] = time.time()
                if title and chat.get('title') in (None, '', 'New chat'):
                    chat['title'] = title
                found = True
                break

        if not found:
            now = time.time()
            chats.append({
                'id': chat_id,
                'title': title or 'New chat',
                'created_at': now,
                'updated_at': now,
            })

        self._save_chatlist(session_id, chats)

    def delete_chat(self, session_id: str, chat_id: str) -> None:
        """Remove a chat and its message history."""
        chats = [c for c in self.list_chats(session_id) if c['id'] != chat_id]
        self._save_chatlist(session_id, chats)
        self.clear_conversation(session_id, chat_id)

    @staticmethod
    def make_title(text: str) -> str:
        """Derive a short chat title from the first user message."""
        text = ' '.join(text.split())
        if len(text) <= MAX_TITLE_LEN:
            return text
        return text[:MAX_TITLE_LEN].rsplit(' ', 1)[0] + '…'

    # ------------------------------------------------------------------ #
    #  Per-chat message history                                          #
    # ------------------------------------------------------------------ #

    def get_conversation_history(
        self, session_id: str, chat_id: str, max_turns: int = 10
    ) -> List[Dict[str, str]]:
        """Retrieve conversation history for a specific chat.

        Tries Redis first, falls back to in-memory dict.

        Args:
            session_id: Unique session identifier.
            chat_id: Unique chat identifier within the session.
            max_turns: Maximum number of recent message pairs to return.

        Returns:
            List of message dicts with 'role' and 'content' keys.
        """
        fallback_key = f"{session_id}:{chat_id}"

        if self._redis_available and self._client is not None:
            try:
                key = self._get_session_key(session_id, chat_id)
                raw = self._client.lrange(key, 0, -1)
                messages = [json.loads(item) for item in raw]
                return messages[-(max_turns * 2):]
            except Exception as exc:
                logger.error("Redis read error [%s/%s]: %s", session_id, chat_id, exc)
                # Fall through to in-memory

        with self._lock:
            messages = self._fallback.get(fallback_key, [])
        return messages[-(max_turns * 2):]

    def add_to_conversation(
        self, session_id: str, chat_id: str, role: str, content: str
    ) -> None:
        """Add a message to a specific chat's history.

        Writes to both Redis (if available) and in-memory dict.

        Args:
            session_id: Unique session identifier.
            chat_id: Unique chat identifier within the session.
            role: Either 'user' or 'assistant'.
            content: The message text.
        """
        message = {"role": role, "content": content}
        fallback_key = f"{session_id}:{chat_id}"

        with self._lock:
            if fallback_key not in self._fallback:
                self._fallback[fallback_key] = []
            self._fallback[fallback_key].append(message)

        if self._redis_available and self._client is not None:
            try:
                key = self._get_session_key(session_id, chat_id)
                self._client.rpush(key, json.dumps(message))
                self._client.expire(key, self.config.REDIS_SESSION_TTL)
            except Exception as exc:
                logger.error("Redis write error [%s/%s]: %s", session_id, chat_id, exc)
                self._redis_available = False

    def clear_conversation(self, session_id: str, chat_id: str) -> None:
        """Delete all message history for a specific chat."""
        fallback_key = f"{session_id}:{chat_id}"
        with self._lock:
            self._fallback.pop(fallback_key, None)

        if self._redis_available and self._client is not None:
            try:
                self._client.delete(self._get_session_key(session_id, chat_id))
            except Exception as exc:
                logger.error("Redis delete error [%s/%s]: %s", session_id, chat_id, exc)

    def health_check(self) -> bool:
        """Check if Redis connection is healthy."""
        if not self._redis_available or self._client is None:
            return False
        try:
            return self._client.ping()
        except Exception:
            return False
