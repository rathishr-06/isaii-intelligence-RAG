
import os
import tempfile
from pathlib import Path

import requests

from fastapi import (
    FastAPI,
    HTTPException,
    UploadFile,
    File,
)
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from .rag import (
    ingest,
    answer_question,
    ingest_website_pages,
    ingest_document,
)

from .crawler import crawl_website

from .document_processor import (
    process_document,
    get_document_summary,
)

from .config import *


# ============================================================
# CONFIGURATION
# ============================================================

MAX_FILE_SIZE = 20 * 1024 * 1024  # 20 MB

ALLOWED_EXTENSIONS = {
    ".pdf",
    ".docx",
    ".txt",
}

ALLOWED_ORIGINS = [
    "http://127.0.0.1:5500",
    "http://localhost:5500",
]


# ============================================================
# INITIALIZE FASTAPI
# ============================================================

app = FastAPI(
    title="Isaii Intelligence API",
    version="0.5.0",
    description=(
        "Unofficial website and document-grounded "
        "RAG prototype with document upload, "
        "retrieval and Chunk Explorer."
    ),
)


# ============================================================
# CORS CONFIGURATION
# ============================================================

app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ============================================================
# REQUEST MODELS
# ============================================================

class ChatRequest(BaseModel):
    question: str = Field(
        min_length=2,
        max_length=1000,
    )


class CrawlRequest(BaseModel):
    url: str = Field(
        min_length=8,
        max_length=2048,
    )

    max_pages: int = Field(
        default=30,
        ge=1,
        le=30,
    )


class ChatResponse(BaseModel):
    answer: str
    sources: list[dict]
    trace: dict | None = None


# ============================================================
# HELPER: VALIDATE UPLOADED FILE
# ============================================================

def validate_uploaded_file(file: UploadFile):

    if not file.filename:
        raise HTTPException(
            status_code=400,
            detail="Filename is required.",
        )

    safe_filename = Path(file.filename).name

    extension = Path(
        safe_filename
    ).suffix.lower()

    if extension not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=400,
            detail="Only PDF, DOCX and TXT files are supported.",
        )

    return safe_filename, extension


# ============================================================
# HELPER: READ UPLOADED FILE
# ============================================================

def read_uploaded_file(file: UploadFile):

    content = file.file.read(
        MAX_FILE_SIZE + 1
    )

    if not content:
        raise HTTPException(
            status_code=400,
            detail="Uploaded file is empty.",
        )

    if len(content) > MAX_FILE_SIZE:
        raise HTTPException(
            status_code=413,
            detail="Maximum upload size is 20 MB.",
        )

    return content


# ============================================================
# HELPER: CREATE TEMPORARY FILE
# ============================================================

def create_temp_file(content: bytes, extension: str):

    temp_file = tempfile.NamedTemporaryFile(
        mode="wb",
        suffix=extension,
        prefix="isaii_",
        delete=False,
    )

    try:
        temp_file.write(content)
        return temp_file.name

    finally:
        temp_file.close()


# ============================================================
# HELPER: CLEANUP TEMPORARY FILE
# ============================================================

def cleanup_temp_file(temp_path):

    if temp_path and os.path.exists(temp_path):
        try:
            os.remove(temp_path)

        except OSError:
            pass


# ============================================================
# HELPER: CLOSE UPLOAD
# ============================================================

def close_upload(file: UploadFile):

    try:
        file.file.close()

    except Exception:
        pass


# ============================================================
# HEALTH CHECK
# ============================================================

@app.get("/health")
def health():

    try:
        response = requests.get(
            f"{OLLAMA_BASE_URL}/api/tags",
            timeout=3,
        )

        response.raise_for_status()

        models = [
            model["name"]
            for model in response.json().get(
                "models",
                [],
            )
        ]

        return {
            "status": "ok",
            "service": "Isaii Intelligence API",
            "ollama": "connected",
            "models": models,
        }

    except Exception as e:

        return {
            "status": "degraded",
            "service": "Isaii Intelligence API",
            "ollama": "unavailable",
            "detail": str(e),
        }


# ============================================================
# LOCAL KNOWLEDGE BASE INGESTION
# ============================================================

@app.post("/ingest")
def reindex():

    try:
        count = ingest()

        return {
            "status": "indexed",
            "message": "Knowledge base indexed successfully.",
            "chunks": count,
        }

    except Exception as e:

        raise HTTPException(
            status_code=503,
            detail=f"Indexing failed: {e}",
        )


# ============================================================
# WEBSITE CRAWLER + RAG INGESTION
# ============================================================

@app.post("/crawl")
def crawl(request: CrawlRequest):

    try:
        pages = crawl_website(
            request.url,
            max_pages=request.max_pages,
        )

        if not pages:
            raise HTTPException(
                status_code=422,
                detail="No crawlable public website pages found.",
            )

        chunks = ingest_website_pages(pages)

        return {
            "status": "indexed",
            "website": request.url,
            "pages_crawled": len(pages),
            "chunks_indexed": chunks,
            "pages": [
                {
                    "title": page.get("title", ""),
                    "url": page.get("url", ""),
                }
                for page in pages
            ],
        }

    except HTTPException:
        raise

    except ValueError as e:

        raise HTTPException(
            status_code=400,
            detail=str(e),
        )

    except Exception as e:

        raise HTTPException(
            status_code=503,
            detail=f"Website crawling failed: {e}",
        )


# ============================================================
# DOCUMENT UPLOAD + RAG INGESTION
# Supported: PDF, DOCX, TXT
# ============================================================

@app.post("/upload")
def upload_document(
    file: UploadFile = File(...),
):

    temp_path = None

    try:
        safe_filename, extension = validate_uploaded_file(file)

        file_content = read_uploaded_file(file)

        temp_path = create_temp_file(
            file_content,
            extension,
        )

        result = ingest_document(
            file_path=temp_path,
            original_filename=safe_filename,
        )

        return {
            "status": "success",
            "file_name": safe_filename,
            "file_size_bytes": len(file_content),
            "result": result,
        }

    except HTTPException:
        raise

    except ValueError as e:

        raise HTTPException(
            status_code=400,
            detail=str(e),
        )

    except Exception as e:

        raise HTTPException(
            status_code=503,
            detail=f"Document ingestion failed: {e}",
        )

    finally:
        cleanup_temp_file(temp_path)
        close_upload(file)


# ============================================================
# CHUNK EXPLORER
# Preview extraction and chunking
# Does NOT index the document in ChromaDB
# ============================================================

@app.post("/debug/chunks")
def debug_chunks(
    file: UploadFile = File(...),
):

    temp_path = None

    try:

        # 1. Validate file
        safe_filename, extension = validate_uploaded_file(file)

        # 2. Read uploaded file
        file_content = read_uploaded_file(file)

        # 3. Create temporary file
        temp_path = create_temp_file(
            file_content,
            extension,
        )

        # 4. Extract and split document
        documents = process_document(temp_path)

        if not documents:
            raise HTTPException(
                status_code=422,
                detail="No text or chunks extracted from document.",
            )

        # 5. Generate document summary
        summary = get_document_summary(documents)

        # 6. Prepare chunk information
        chunks = []

        for index, doc in enumerate(documents):

            metadata = doc.metadata or {}

            chunks.append({
                "chunk_id": index,

                "chunk_index": metadata.get(
                    "chunk_index",
                    index,
                ),

                "content": doc.page_content,

                "token_count": metadata.get(
                    "token_count",
                    0,
                ),

                "page_number": metadata.get(
                    "page_number",
                ),

                "source": safe_filename,

                "metadata": metadata,
            })

        # 7. Calculate statistics
        total_chunks = len(chunks)

        total_tokens = sum(
            chunk["token_count"]
            for chunk in chunks
        )

        average_tokens = (
            total_tokens / total_chunks
            if total_chunks
            else 0
        )

        # 8. Return preview
        return {
            "status": "success",

            "message": "Document chunking preview completed.",

            "indexed": False,

            "document": {
                "file_name": safe_filename,
                "file_extension": extension,
                "file_size_bytes": len(file_content),
                "file_id": summary.get("file_id"),
            },

            "statistics": {
                "total_chunks": total_chunks,
                "total_tokens": total_tokens,
                "average_tokens": round(
                    average_tokens,
                    2,
                ),
            },

            "summary": summary,

            "chunks": chunks,
        }

    except HTTPException:
        raise

    except ValueError as e:

        raise HTTPException(
            status_code=400,
            detail=str(e),
        )

    except Exception as e:

        raise HTTPException(
            status_code=503,
            detail=f"Chunk processing failed: {e}",
        )

    finally:
        cleanup_temp_file(temp_path)
        close_upload(file)


# ============================================================
# RAG CHAT ENDPOINT
# ============================================================

@app.post(
    "/chat",
    response_model=ChatResponse,
)
def chat(request: ChatRequest):

    try:

        result = answer_question(
            request.question
        )

        return result

    except Exception as e:

        raise HTTPException(
            status_code=503,
            detail=f"Chat failed: {e}",
        )


# ============================================================
# ROOT ENDPOINT
# ============================================================

@app.get("/")
def root():

    return {
        "message": "Welcome to Isaii Intelligence API",
        "version": "0.5.0",
        "docs": "/docs",
        "health": "/health",
        "endpoints": [
            "/health",
            "/ingest",
            "/crawl",
            "/upload",
            "/debug/chunks",
            "/chat",
        ],
    }
