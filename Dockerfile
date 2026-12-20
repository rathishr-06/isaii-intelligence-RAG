# Hugging Face Space: Ollama + FastAPI + Streamlit in one container
FROM python:3.12-slim

RUN apt-get update \
 && apt-get install -y --no-install-recommends curl ca-certificates zstd \
 && rm -rf /var/lib/apt/lists/* \
 && curl -fsSL https://ollama.com/install.sh | sh

# HF Spaces run the container as user 1000
RUN useradd -m -u 1000 user
ENV HOME=/home/user \
    OLLAMA_MODELS=/opt/ollama/models \
    OLLAMA_HOST=127.0.0.1:11434 \
    OLLAMA_BASE_URL=http://127.0.0.1:11434 \
    PYTHONUNBUFFERED=1

WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Bake the models into the image so the Space starts without downloading them
RUN mkdir -p $OLLAMA_MODELS \
 && (ollama serve > /tmp/ollama.log 2>&1 &) \
 && for i in $(seq 1 30); do curl -sf http://127.0.0.1:11434/api/version && break; sleep 1; done \
 && ollama pull qwen2.5:3b \
 && ollama pull nomic-embed-text \
 && chown -R user:user /opt/ollama

COPY --chown=user:user . .
RUN chmod +x start.sh

USER user
EXPOSE 7860
CMD ["./start.sh"]
