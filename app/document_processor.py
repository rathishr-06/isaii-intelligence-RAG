
"""
Isaii Intelligence - Document Processor

Supported formats:
    PDF
    DOCX
    TXT

Pipeline:
    File -> Text Extraction -> Token-aware Chunking
         -> Metadata -> LangChain Documents
"""

from pathlib import Path
from hashlib import sha256
from typing import List, Dict, Any
import re

import tiktoken

from pypdf import PdfReader
from docx import Document as DocxDocument

from langchain_core.documents import Document
from langchain_text_splitters import RecursiveCharacterTextSplitter


# ============================================================
# 1. CONFIGURATION
# ============================================================

CHUNK_SIZE = 500
CHUNK_OVERLAP = 80

SUPPORTED_EXTENSIONS = {
    ".pdf",
    ".docx",
    ".txt"
}

MAX_FILE_SIZE_MB = 20

ENCODING = tiktoken.get_encoding("cl100k_base")


# ============================================================
# 2. FILE VALIDATION
# ============================================================

def validate_file(file_path: str):
    """
    Validate file extension and size.
    """

    path = Path(file_path)

    if not path.exists():
        raise FileNotFoundError(
            f"File not found: {path}"
        )

    if not path.is_file():
        raise ValueError(
            "The provided path is not a file."
        )

    extension = path.suffix.lower()

    if extension not in SUPPORTED_EXTENSIONS:
        raise ValueError(
            f"Unsupported file format: {extension}. "
            "Supported formats: PDF, DOCX, TXT."
        )

    file_size_mb = path.stat().st_size / (1024 * 1024)

    if file_size_mb > MAX_FILE_SIZE_MB:
        raise ValueError(
            f"File exceeds the {MAX_FILE_SIZE_MB} MB limit."
        )

    if file_size_mb == 0:
        raise ValueError("The uploaded file is empty.")

    return path


# ============================================================
# 3. FILE HASH
# ============================================================

def calculate_file_hash(file_path: Path) -> str:
    """
    Generate SHA256 hash for document identification.
    """

    digest = sha256()

    with file_path.open("rb") as file:

        for block in iter(
            lambda: file.read(1024 * 1024),
            b""
        ):
            digest.update(block)

    return digest.hexdigest()


# ============================================================
# 4. TEXT CLEANING
# ============================================================

def clean_text(text: str) -> str:
    """
    Clean extracted text without removing useful content.
    """

    if not text:
        return ""

    text = text.replace("\x00", " ")

    text = text.replace("\r\n", "\n")
    text = text.replace("\r", "\n")

    text = re.sub(
        r"[ \t]+",
        " ",
        text
    )

    text = re.sub(
        r"\n{3,}",
        "\n\n",
        text
    )

    return text.strip()


# ============================================================
# 5. PDF EXTRACTION
# ============================================================

def extract_pdf(file_path: Path) -> List[Dict[str, Any]]:
    """
    Extract text page by page.

    Page numbers are one-based.
    """

    reader = PdfReader(str(file_path))

    if reader.is_encrypted:
        raise ValueError(
            "Encrypted PDFs are not supported. "
            "Please upload an unlocked PDF."
        )

    extracted_pages = []

    for page_index, page in enumerate(reader.pages):

        try:
            text = page.extract_text() or ""

        except Exception as error:
            raise ValueError(
                f"Could not extract PDF page "
                f"{page_index + 1}: {error}"
            ) from error

        text = clean_text(text)

        if not text:
            continue

        extracted_pages.append({
            "text": text,
            "page_number": page_index + 1
        })

    if not extracted_pages:
        raise ValueError(
            "No extractable text found in this PDF. "
            "It may be a scanned document requiring OCR."
        )

    return extracted_pages


# ============================================================
# 6. DOCX EXTRACTION
# ============================================================

def extract_docx(file_path: Path) -> List[Dict[str, Any]]:
    """
    Extract paragraphs and table content from DOCX.

    DOCX does not provide reliable physical page numbers
    through python-docx, so page_number is not assigned.
    """

    document = DocxDocument(str(file_path))

    content_parts = []

    for paragraph in document.paragraphs:

        text = clean_text(paragraph.text)

        if text:
            content_parts.append(text)

    # Extract table content

    for table in document.tables:

        for row in table.rows:

            cells = [
                clean_text(cell.text)
                for cell in row.cells
            ]

            cells = [
                cell for cell in cells if cell
            ]

            if cells:
                content_parts.append(
                    " | ".join(cells)
                )

    full_text = "\n\n".join(content_parts)

    if not full_text.strip():
        raise ValueError(
            "No readable text found in this DOCX file."
        )

    return [{
        "text": full_text,
        "page_number": None
    }]


# ============================================================
# 7. TXT EXTRACTION
# ============================================================

def extract_txt(file_path: Path) -> List[Dict[str, Any]]:
    """
    Extract plain text from TXT files.
    """

    text = None

    for encoding in ("utf-8-sig", "utf-8", "cp1252"):

        try:
            text = file_path.read_text(
                encoding=encoding
            )
            break

        except UnicodeDecodeError:
            continue

    if text is None:
        raise ValueError(
            "Could not decode TXT file. "
            "Please upload a UTF-8 encoded text file."
        )

    text = clean_text(text)

    if not text:
        raise ValueError(
            "The TXT file contains no readable text."
        )

    return [{
        "text": text,
        "page_number": None
    }]


# ============================================================
# 8. TOKEN COUNTING
# ============================================================

def count_tokens(text: str) -> int:
    """
    Count tokens using cl100k_base tokenizer.

    Note:
    This is an approximate token count for the
    nomic-embed-text model, not its exact tokenizer.
    """

    return len(
        ENCODING.encode(text)
    )


# ============================================================
# 9. TOKEN-AWARE CHUNKER
# ============================================================

def get_token_splitter():

    return RecursiveCharacterTextSplitter(
        chunk_size=CHUNK_SIZE,
        chunk_overlap=CHUNK_OVERLAP,

        length_function=count_tokens,

        separators=[
            "\n\n",
            "\n",
            ". ",
            "? ",
            "! ",
            "; ",
            ", ",
            " ",
            ""
        ],

        keep_separator=True
    )


# ============================================================
# 10. DOCUMENT PROCESSING
# ============================================================

def process_document(
    file_path: str,
    original_filename: str = None
) -> List[Document]:
    """
    Complete document processing pipeline.

    Returns:
        List of LangChain Document objects.
    """

    path = validate_file(file_path)

    extension = path.suffix.lower()

    filename = (
        original_filename
        or path.name
    )

    file_id = calculate_file_hash(path)

    # STEP 1: Extract text

    if extension == ".pdf":

        pages = extract_pdf(path)

    elif extension == ".docx":

        pages = extract_docx(path)

    elif extension == ".txt":

        pages = extract_txt(path)

    else:

        raise ValueError(
            "Unsupported document format."
        )

    # STEP 2: Create token-aware splitter

    splitter = get_token_splitter()

    # STEP 3: Split extracted text

    final_documents = []

    chunk_index = 0

    for page in pages:

        page_text = page["text"]

        page_number = page["page_number"]

        chunks = splitter.split_text(page_text)

        for chunk in chunks:

            chunk = clean_text(chunk)

            if not chunk:
                continue

            metadata = {
                "source_type": "document",

                "file_id": file_id,

                "file_name": filename,

                "file_extension": extension,

                "page_number": page_number,

                "chunk_index": chunk_index,

                "token_count": count_tokens(chunk),

                "source": filename
            }

            final_documents.append(
                Document(
                    page_content=chunk,
                    metadata=metadata
                )
            )

            chunk_index += 1

    if not final_documents:
        raise ValueError(
            "Document processing generated zero chunks."
        )

    return final_documents


# ============================================================
# 11. PROCESSING SUMMARY
# ============================================================

def get_document_summary(
    documents: List[Document]
) -> Dict[str, Any]:
    """
    Return document processing statistics.
    """

    if not documents:
        return {
            "file_name": None,
            "file_id": None,
            "total_chunks": 0,
            "total_tokens": 0,
            "pages": []
        }

    first_metadata = documents[0].metadata

    total_tokens = sum(
        doc.metadata.get("token_count", 0)
        for doc in documents
    )

    pages = sorted({
        doc.metadata["page_number"]
        for doc in documents
        if doc.metadata.get("page_number") is not None
    })

    return {
        "file_name": first_metadata.get("file_name"),

        "file_id": first_metadata.get("file_id"),

        "total_chunks": len(documents),

        "total_tokens": total_tokens,

        "pages": pages
    }
