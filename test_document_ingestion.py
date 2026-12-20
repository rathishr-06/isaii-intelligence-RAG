
from app.rag import ingest_document

result = ingest_document(
    file_path="data/test_document.txt"
)

print("\nDOCUMENT INGESTION RESULT")
print("-" * 45)

for key, value in result.items():
    print(f"{key}: {value}")
