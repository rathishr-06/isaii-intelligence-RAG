
from pathlib import Path
from app.document_processor import (
    process_document,
    get_document_summary
)


# ==========================================
# ISAIi INTELLIGENCE - CHUNK EXPLORER
# ==========================================

FILE_PATH = "data/test_document.txt"


def print_separator():
    print("=" * 80)


def main():

    print_separator()
    print("       ISAII INTELLIGENCE - CHUNK EXPLORER")
    print_separator()

    # STEP 1: Validate document
    file_path = Path(FILE_PATH)

    if not file_path.exists():
        print(f"\nERROR: File not found: {FILE_PATH}")
        return

    print("\n[1] DOCUMENT INFORMATION")
    print_separator()

    print(f"File Name : {file_path.name}")
    print(f"File Size : {file_path.stat().st_size} bytes")
    print(f"File Type : {file_path.suffix}")

    # STEP 2: Process document
    print("\n[2] PROCESSING DOCUMENT...")
    print_separator()

    try:
        documents = process_document(str(file_path))

    except Exception as error:
        print(f"\nProcessing failed: {error}")
        return

    if not documents:
        print("\nNo chunks generated.")
        return

    print("Document processing completed successfully!")

    # STEP 3: Display generated chunks
    print("\n[3] GENERATED CHUNKS")
    print_separator()

    total_tokens = 0

    for index, doc in enumerate(documents, start=1):

        metadata = doc.metadata

        chunk_index = metadata.get("chunk_index", index)
        token_count = metadata.get("token_count", 0)
        page_number = metadata.get("page_number", "N/A")
        source = metadata.get("source", FILE_PATH)

        total_tokens += token_count

        print(f"\nCHUNK {index}")
        print("-" * 80)

        print(f"Chunk Index : {chunk_index}")
        print(f"Token Count : {token_count}")
        print(f"Page Number : {page_number}")
        print(f"Source      : {source}")

        print("\nCONTENT:")
        print(doc.page_content)

        print_separator()

    # STEP 4: Document summary
    print("\n[4] DOCUMENT SUMMARY")
    print_separator()

    summary = get_document_summary(documents)

    print(summary)

    # STEP 5: Additional statistics
    print("\n[5] CHUNK STATISTICS")
    print_separator()

    print(f"Total Chunks       : {len(documents)}")
    print(f"Total Tokens       : {total_tokens}")

    if documents:
        average_tokens = total_tokens / len(documents)
        print(f"Average Tokens     : {average_tokens:.2f}")

    print_separator()
    print("       CHUNK EXPLORER TEST COMPLETED")
    print_separator()


if __name__ == "__main__":
    main()
