
from app.rag import retrieve_documents, build_context

QUESTION = "What are the key skills mentioned in this resume?"

def main():
    print("=" * 65)
    print("ISAII INTELLIGENCE - DOCUMENT RETRIEVAL DEBUG")
    print("=" * 65)

    # STEP 1: Retrieve relevant chunks
    print("\n[1] Retrieving documents...")

    try:
        docs = retrieve_documents(QUESTION)
    except Exception as error:
        print("RETRIEVAL ERROR:", error)
        return

    print("Retrieved chunks:", len(docs))

    if not docs:
        print("\nNo relevant documents retrieved.")
        return

    # STEP 2: Inspect retrieved results
    print("\n[2] RETRIEVED DOCUMENT DETAILS")

    for index, item in enumerate(docs, start=1):
        document = item["document"]
        score = item["score"]
        metadata = document.metadata or {}

        print("\n" + "-" * 65)
        print(f"RESULT: {index}")
        print("RELEVANCE SCORE:", score)
        print("SOURCE TYPE:", metadata.get("source_type"))
        print("FILE NAME:", metadata.get("file_name"))
        print("FILE ID:", metadata.get("file_id"))
        print("PAGE NUMBER:", metadata.get("page_number"))
        print("\nCONTENT:")
        print(document.page_content[:1000])

    # STEP 3: Build context
    print("\n" + "=" * 65)
    print("[3] BUILDING RAG CONTEXT")
    print("=" * 65)

    try:
        context, source_map = build_context(docs)

        print("\nSOURCE MAP:")
        print(source_map)

        print("\nGENERATED CONTEXT:")
        print(context)

    except Exception as error:
        print("CONTEXT BUILDING ERROR:", error)
        return

    # STEP 4: Final validation
    print("\n" + "=" * 65)
    print("[4] VALIDATION")
    print("=" * 65)

    document_count = sum(
        1 for item in docs
        if item["document"].metadata.get("source_type") == "document"
    )

    website_count = sum(
        1 for item in docs
        if item["document"].metadata.get("source_type") == "website"
    )

    print("Document chunks:", document_count)
    print("Website chunks:", website_count)
    print("Context generated:", bool(context))

    if document_count:
        print("\nSUCCESS: Uploaded document retrieved!")
    else:
        print("\nWARNING: No uploaded document found in retrieved results.")

    print("\nDEBUG TEST COMPLETED.")

if __name__ == "__main__":
    main()
