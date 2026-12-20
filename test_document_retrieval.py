from app.rag import retrieve_documents

question = "What services does Isaii Technologies provide?"

results = retrieve_documents(question)

print("\nRETRIEVED DOCUMENTS")
print("-" * 45)

for item in results:

    doc = item["document"]

    print("\nContent:")
    print(doc.page_content)

    print("\nMetadata:")
    print(doc.metadata)

    print("\nRelevance score:")
    print(item["score"])