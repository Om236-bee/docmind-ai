"""Cross-encoder reranker for improving retrieval quality."""
from typing import List, Optional
from dataclasses import dataclass

from app.core.config import settings
from app.rag.retriever import RetrievalResult


@dataclass
class RerankResult:
    """Result after reranking."""
    id: str
    text: str
    metadata: dict
    score: float
    source: str


class CrossEncoderReranker:
    """Cross-encoder reranker using sentence-transformers."""

    def __init__(self):
        self.model = None
        self._load_model()

    def _load_model(self):
        """Load cross-encoder model."""
        try:
            from sentence_transformers import CrossEncoder
            self.model = CrossEncoder(settings.RERANK_MODEL, device=settings.EMBEDDING_DEVICE)
        except Exception:
            self.model = None

    def rerank(
        self,
        query: str,
        results: List[RetrievalResult],
        top_k: Optional[int] = None,
    ) -> List[RerankResult]:
        """Rerank results using cross-encoder."""
        if not self.model or not results:
            return [
                RerankResult(
                    id=r.id,
                    text=r.text,
                    metadata=r.metadata,
                    score=r.score,
                    source=r.source,
                )
                for r in results[:top_k]
            ]

        # Prepare pairs for cross-encoder
        pairs = [(query, r.text) for r in results]

        # Get scores
        scores = self.model.predict(pairs)

        # Create reranked results
        reranked = []
        for i, result in enumerate(results):
            reranked.append(RerankResult(
                id=result.id,
                text=result.text,
                metadata=result.metadata,
                score=float(scores[i]),
                source=result.source,
            ))

        # Sort by cross-encoder score
        reranked.sort(key=lambda x: x.score, reverse=True)

        return reranked[:top_k] if top_k else reranked


def get_reranker() -> Optional[CrossEncoderReranker]:
    """Get reranker instance if enabled."""
    if not settings.ENABLE_RERANK:
        return None
    return CrossEncoderReranker()