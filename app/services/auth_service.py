"""Authentication Service — SQLite-backed user accounts.

Keeps things dependency-light: a single local SQLite file stores
users with salted/hashed passwords (via werkzeug.security). No
plaintext password is ever stored or logged.
"""

import logging
import sqlite3
import time
import uuid
from pathlib import Path
from typing import Optional

from werkzeug.security import check_password_hash, generate_password_hash

logger = logging.getLogger(__name__)


class AuthError(Exception):
    """Raised for user-facing auth problems (bad input, duplicate account, etc.)."""


class User:
    """Simple user record. Compatible with Flask-Login's expected interface."""

    def __init__(self, id: str, username: str, email: str, created_at: float):
        self.id = id
        self.username = username
        self.email = email
        self.created_at = created_at

    # --- Flask-Login required properties ---
    @property
    def is_authenticated(self) -> bool:
        return True

    @property
    def is_active(self) -> bool:
        return True

    @property
    def is_anonymous(self) -> bool:
        return False

    def get_id(self) -> str:
        return self.id


class AuthService:
    """Handles user registration, login, and lookup against a local SQLite DB."""

    def __init__(self, db_path: str) -> None:
        self.db_path = db_path
        Path(db_path).parent.mkdir(parents=True, exist_ok=True)
        self._init_db()

    def _connect(self) -> sqlite3.Connection:
        conn = sqlite3.connect(self.db_path)
        conn.row_factory = sqlite3.Row
        return conn

    def _init_db(self) -> None:
        with self._connect() as conn:
            conn.execute("""
                CREATE TABLE IF NOT EXISTS users (
                    id TEXT PRIMARY KEY,
                    username TEXT UNIQUE NOT NULL,
                    email TEXT UNIQUE NOT NULL,
                    password_hash TEXT NOT NULL,
                    created_at REAL NOT NULL
                )
            """)
        logger.info("Auth DB ready at %s", self.db_path)

    @staticmethod
    def _row_to_user(row: sqlite3.Row) -> User:
        return User(row['id'], row['username'], row['email'], row['created_at'])

    def get_user_by_id(self, user_id: str) -> Optional[User]:
        with self._connect() as conn:
            row = conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
        return self._row_to_user(row) if row else None

    def register(self, username: str, email: str, password: str) -> User:
        """Create a new user account. Raises AuthError on invalid/duplicate input."""
        username = (username or '').strip()
        email = (email or '').strip().lower()

        if len(username) < 3:
            raise AuthError("Username must be at least 3 characters.")
        if '@' not in email or '.' not in email.split('@')[-1]:
            raise AuthError("Please enter a valid email address.")
        if len(password or '') < 6:
            raise AuthError("Password must be at least 6 characters.")

        with self._connect() as conn:
            existing = conn.execute(
                "SELECT id FROM users WHERE username = ? OR email = ?",
                (username, email),
            ).fetchone()
            if existing:
                raise AuthError("An account with that username or email already exists.")

            user_id = uuid.uuid4().hex
            password_hash = generate_password_hash(password)
            created_at = time.time()
            conn.execute(
                "INSERT INTO users (id, username, email, password_hash, created_at) "
                "VALUES (?, ?, ?, ?, ?)",
                (user_id, username, email, password_hash, created_at),
            )
            conn.commit()

        logger.info("New user registered: %s", username)
        return User(user_id, username, email, created_at)

    def authenticate(self, identifier: str, password: str) -> User:
        """Verify credentials (identifier = username or email). Raises AuthError on failure."""
        identifier = (identifier or '').strip().lower()
        with self._connect() as conn:
            row = conn.execute(
                "SELECT * FROM users WHERE lower(username) = ? OR lower(email) = ?",
                (identifier, identifier),
            ).fetchone()

        if not row or not check_password_hash(row['password_hash'], password or ''):
            raise AuthError("Incorrect username/email or password.")

        return self._row_to_user(row)
