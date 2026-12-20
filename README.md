---
title: Isaii Intelligence Prototype
emoji: 🔎
colorFrom: blue
colorTo: indigo
sdk: docker
app_port: 7860
pinned: false
short_description: RAG company knowledge assistant (prototype)
---

# Isaii Intelligence (unofficial prototype)

A small RAG-powered company knowledge assistant grounded in public information from https://isaii.in/. This is an independent interview prototype, not an official Isaii Technologies product.

## Architecture
Streamlit UI → FastAPI → LangChain retrieval → ChromaDB → Ollama Qwen model → answer with source links.
Ollama `nomic-embed-text` creates embeddings; `qwen2.5:3b` generates answers.

## Requirements
- Python 3.10+
- Ollama installed and running
- Models: `qwen2.5:3b` and `nomic-embed-text`

## Windows PowerShell setup
```powershell
py -3.12 -m venv .venv
.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
pip install -r requirements.txt
copy .env.example .env
ollama pull qwen2.5:3b
ollama pull nomic-embed-text
```

Open two terminals, activate `.venv` in both.

Terminal 1 – API:
```powershell
uvicorn app.main:app --reload
```

Terminal 2 – UI:
```powershell
streamlit run ui.py
```

Open the Streamlit URL shown in the terminal (normally http://localhost:8501). In the sidebar, click **Index / Refresh company knowledge** once before chatting. API docs: http://localhost:8000/docs.

## Test questions
- What services does Isaii offer?
- What is Gram Operations?
- Explain Isaii Leads.
- What does the HRMS manage?
- Does the website publish exact pricing?
- What is the internal architecture of Isaii's products? (Should decline to guess.)

## Important limitations
- The knowledge base is a curated starter snapshot of public website content, not a complete crawl.
- No private company data, customer records, or credentials are included.
- Website claims are repeated as published claims and are not independently verified.
- This is a local prototype, not production-ready. Add authentication, rate limiting, privacy controls, monitoring, robust evaluation and approved content before any real deployment.
