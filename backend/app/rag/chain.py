"""RAG chain for generating answers with citations."""
import google.generativeai as genai
from typing import List, Optional, AsyncGenerator
import json

from app.core.config import settings
from app.rag.prompts import (
    RAG_SYSTEM_PROMPT,
    format_context_for_prompt,
    format_citations_for_prompt,
    create_citation_objects,
    Citation,
)
from app.rag.retriever import HybridRetriever, RetrievalResult


class RAGChain:
    """RAG chain for question answering."""

    def __init__(self, user_id: str):
        self.user_id = user_id
        self.retriever = HybridRetriever(user_id)

        # Configure Gemini
        if settings.GEMINI_API_KEY:
            genai.configure(api_key=settings.GEMINI_API_KEY)
            self.model = genai.GenerativeModel(settings.GEMINI_MODEL)
        else:
            self.model = None

    def _build_prompt(self, query: str, results: List[RetrievalResult]) -> str:
        """Build the prompt with context and citations."""
        context = format_context_for_prompt(results)
        citations = format_citations_for_prompt(results)

        return RAG_SYSTEM_PROMPT.format(context=context, citations=citations) + f"\n\nQuestion: {query}\n\nAnswer:"

    async def answer(
        self,
        query: str,
        document_ids: Optional[List[str]] = None,
        chat_history: Optional[List[dict]] = None,
    ) -> dict:
        """Generate answer with citations."""
        if not self.model:
            return {
                "answer": "Gemini API key not configured. Please set GEMINI_API_KEY in environment.",
                "citations": [],
                "retrieval_results": [],
            }

        # Rewrite query if chat history provided
        if chat_history:
            query = await self._rewrite_query(query, chat_history)

        # Retrieve relevant chunks
        retrieval_results = self.retriever.search(
            query=query,
            document_ids=document_ids,
        )

        if not retrieval_results:
            return {
                "answer": "I couldn't find this in the uploaded documents.",
                "citations": [],
                "retrieval_results": [],
            }

        # Build prompt and generate answer
        prompt = self._build_prompt(query, retrieval_results)

        try:
            response = self.model.generate_content(prompt)
            answer = response.text if response.text else "I couldn't generate an answer."
        except Exception as e:
            answer = f"Error generating answer: {str(e)}"

        # Create citation objects
        citations = create_citation_objects(retrieval_results)

        return {
            "answer": answer,
            "citations": [c.__dict__ for c in citations],
            "retrieval_results": [
                {
                    "id": r.id,
                    "metadata": r.metadata,
                    "score": r.score,
                    "source": r.source,
                }
                for r in retrieval_results
            ],
        }

    async def answer_stream(
        self,
        query: str,
        document_ids: Optional[List[str]] = None,
        chat_history: Optional[List[dict]] = None,
    ) -> AsyncGenerator[str, None]:
        """Generate streaming answer with citations."""
        if not self.model:
            yield json.dumps({
                "type": "error",
                "content": "Gemini API key not configured.",
            }) + "\n"
            return

        # Rewrite query if chat history provided
        if chat_history:
            query = await self._rewrite_query(query, chat_history)

        # Retrieve relevant chunks
        retrieval_results = self.retriever.search(
            query=query,
            document_ids=document_ids,
        )

        if not retrieval_results:
            yield json.dumps({
                "type": "answer",
                "content": "I couldn't find this in the uploaded documents.",
            }) + "\n"

            yield json.dumps({
                "type": "citations",
                "content": [],
            }) + "\n"
            return

        # Send retrieval info
        yield json.dumps({
            "type": "retrieval",
            "content": [
                {
                    "id": r.id,
                    "metadata": r.metadata,
                    "score": r.score,
                    "source": r.source,
                }
                for r in retrieval_results
            ],
        }) + "\n"

        # Build prompt and generate streaming answer
        prompt = self._build_prompt(query, retrieval_results)

        try:
            response = self.model.generate_content(prompt, stream=True)

            for chunk in response:
                if chunk.text:
                    yield json.dumps({
                        "type": "answer",
                        "content": chunk.text,
                    }) + "\n"

            # Send citations at the end
            citations = create_citation_objects(retrieval_results)
            yield json.dumps({
                "type": "citations",
                "content": [c.__dict__ for c in citations],
            }) + "\n"

        except Exception as e:
            yield json.dumps({
                "type": "error",
                "content": f"Error generating answer: {str(e)}",
            }) + "\n"

    async def _rewrite_query(self, query: str, chat_history: List[dict]) -> str:
        """Rewrite query using chat history."""
        # Simple implementation - just prepend recent context
        recent_messages = chat_history[-4:]  # Last 4 messages
        history_text = "\n".join([
            f"{msg['role']}: {msg['content']}" for msg in recent_messages
        ])

        rewrite_prompt = f"""Given the following conversation history and a follow-up question, rephrase the follow-up question to be a standalone question.

Chat History:
{history_text}

Follow-up Question: {query}

Standalone Question:"""

        try:
            response = self.model.generate_content(rewrite_prompt)
            return response.text.strip() if response.text else query
        except Exception:
            return query