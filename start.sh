#!/bin/sh
set -e

ollama serve &
until curl -sf http://127.0.0.1:11434/api/version > /dev/null; do sleep 1; done
echo "Ollama is up"

uvicorn app.main:app --host 127.0.0.1 --port 8000 &
until curl -sf http://127.0.0.1:8000/health > /dev/null; do sleep 1; done
echo "API is up"

# Build the knowledge base index on startup (chroma_db is not in the repo)
curl -sf -X POST http://127.0.0.1:8000/ingest && echo " <- knowledge base indexed" || echo "Indexing failed; use the sidebar button"

exec streamlit run ui.py \
  --server.port 7860 \
  --server.address 0.0.0.0 \
  --server.headless true \
  --browser.gatherUsageStats false
