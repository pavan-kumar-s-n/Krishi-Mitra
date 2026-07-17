# 🌾 Krishi Mitra

An AI-powered agriculture assistant that helps farmers with crop recommendations, pest and disease identification, soil guidance, weather-based suggestions, and agricultural queries using Large Language Models (LLMs), speech processing, and conversation memory.

---

## 🚀 Features

* 🤖 AI-powered agricultural chatbot
* 🌱 Crop and farming guidance
* 🐛 Pest and disease assistance
* 🎤 Speech-to-Text using Groq Whisper
* 🔊 Text-to-Speech responses
* 🧠 Conversation memory with Redis (optional)
* 💬 Multi-turn conversations
* 🌐 Flask-based web application

---

## 🛠️ Tech Stack

* Python
* Flask
* Groq API
* Redis (Optional)
* HTML, CSS, JavaScript

---

# 📋 Prerequisites

Before running the project, make sure you have:

* Python 3.12 or later
* Git

---

# 📥 Installation

## 1. Clone the Repository

```bash
git clone <repository-url>
cd Krishi_Mitra
```

---

## 2. Create a Virtual Environment

### Windows

```bash
python -m venv .venv
```

### macOS / Linux

```bash
python3 -m venv .venv
```

---

## 3. Activate the Virtual Environment

### Windows (PowerShell)

```powershell
.\.venv\Scripts\Activate.ps1
```

### Windows (Command Prompt)

```cmd
.venv\Scripts\activate.bat
```

### macOS / Linux

```bash
source .venv/bin/activate
```

---

## 4. Install Dependencies

```bash
pip install -r requirements.txt
```

---

## 5. Configure Environment Variables

Create a `.env` file in the project root and add the following configuration:

```env
# ---------------- Groq ----------------
GROQ_API_KEY=your_groq_api_key

LLM_MODEL=openai/gpt-oss-120b
LLM_VISION_MODEL=meta-llama/llama-4-scout-17b-16e-instruct

LLM_TEMPERATURE=0.3
LLM_MAX_TOKENS=2048

# -------- Speech-to-Text --------
STT_MODEL=whisper-large-v3-turbo

# -------- Text-to-Speech --------
TTS_MODEL=canopylabs/orpheus-v1-english
TTS_VOICE=autumn

# -------- Redis (Optional) --------
REDIS_HOST=localhost
REDIS_PORT=6379
REDIS_SSL=false
REDIS_SESSION_TTL=3600

# -------- Flask --------
FLASK_SECRET_KEY=your_secret_key
FLASK_DEBUG=true
LOG_LEVEL=INFO
```

> **Note:** Redis is optional. If Redis is not running, Krishi Mitra automatically falls back to in-memory conversation storage.

---

# ▶️ Run the Application

Start the Flask application using:

```bash
python run.py
```

---

# 🌐 Access the Application

Once the server starts, open your browser and visit:

```
http://127.0.0.1:5000
```

or

```
http://localhost:5000
```

---

# 🛑 Stop the Server

Press:

```
Ctrl + C
```

to stop the Flask server.

---

# 📁 Project Structure

```
Krishi_Mitra/
│
├── app/
├── static/
├── templates/
├── run.py
├── requirements.txt
├── .env.example
└── README.md
```

---

# 🔑 Environment Variables

| Variable         | Description                          |
| ---------------- | ------------------------------------ |
| GROQ_API_KEY     | Groq API key                         |
| LLM_MODEL        | LLM model used for chat              |
| LLM_VISION_MODEL | Vision model for image understanding |
| STT_MODEL        | Speech-to-Text model                 |
| TTS_MODEL        | Text-to-Speech model                 |
| REDIS_HOST       | Redis server host                    |
| REDIS_PORT       | Redis server port                    |
| FLASK_SECRET_KEY | Flask secret key                     |
| FLASK_DEBUG      | Enable Flask debug mode              |

---

# 🤝 Contributing

Contributions are welcome!

1. Fork the repository.
2. Create a new feature branch.
3. Commit your changes.
4. Push the branch.
5. Open a Pull Request.

---

---

**Made with ❤️ to empower farmers through AI.**
