from app.document_processor import (
    process_document,
    get_document_summary
)

documents = process_document(
    "data/test_document.txt"
)

print("\n--- GENERATED CHUNKS ---")

for doc in documents:
    print("\nChunk:", doc.metadata["chunk_index"])
    print("Token count:", doc.metadata["token_count"])
    print("Content:", doc.page_content)

print("\n--- DOCUMENT SUMMARY ---")

print(get_document_summary(documents))