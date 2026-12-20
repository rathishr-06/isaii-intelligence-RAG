import os
from dotenv import load_dotenv
load_dotenv()
OLLAMA_BASE_URL = os.getenv('OLLAMA_BASE_URL', 'http://localhost:11434')
LLM_MODEL = os.getenv('LLM_MODEL', 'qwen2.5:3b')
EMBEDDING_MODEL = os.getenv('EMBEDDING_MODEL', 'nomic-embed-text')
CHROMA_DIR = os.getenv('CHROMA_DIR', './chroma_db')
COLLECTION_NAME = os.getenv('COLLECTION_NAME', 'isaii_company_knowledge')
