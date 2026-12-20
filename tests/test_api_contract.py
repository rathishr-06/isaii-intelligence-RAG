from pydantic import ValidationError
import sys
sys.path.insert(0, '.')
from app.main import ChatRequest

def test_valid_question():
    assert ChatRequest(question='What is RAG?').question == 'What is RAG?'

def test_rejects_too_short_question():
    try:
        ChatRequest(question='a')
        assert False
    except ValidationError:
        assert True
