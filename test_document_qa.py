
from app.rag import answer_question

question = "What services does Isaii Technologies provide?"

result = answer_question(question)

print("\nDOCUMENT RAG ANSWER")
print("-" * 50)

print("\nAnswer:")
print(result["answer"])

print("\nSources:")
for source in result["sources"]:
    print(source)
