"""Phase 3: Hybrid search API implementation combining vector search and BM25 keyword search with Reciprocal Rank Fusion [RRF]."""
from typing import List, Dict, Any, Optional
from dataclasses import dataclass
from uuid import UUID

from app.rag.embeddings import get_embedder
from app.rag.vector_store import get_user_vector_store, SearchResult
from app.rag.bm25 import get_user_bm25_index, BM25Result


@dataclass
class HybridSearchResult:
    id: str
    text: str
    metadata: Dict[str, Any]
    score: float
    vector_score: Optional[float] = None
    bm25_score: Optional[float] = None


class HybridSearchService:
    """Combines vector search and BM25 keyword search using Reciprocal Rank Fusion (RRF)."""

    def __init__(self, user_id: str):
        self.user_id = user_id
        self.embedder = get_embedder()
        self.vector_store = get_user_vector_store(user_id)
        self.bm25_index = get_user_bm25_index(user_id)

    def search(
        self,
        query: str,
        k: int = 5,
        filter_metadata: Optional[Dict[str, Any]] = None,
        rrf_k: int = 60,
        alpha: float = 0.5,  # Weight between vector (alpha) and keyword (1 - alpha) if desired, or pure RRF
    ) -> List[HybridSearchResult]:
        """
        Perform hybrid search using vector similarity and BM25, combined via Reciprocal Rank Fusion.
        """
        if not query.strip():
            return []

        # 1. Vector Search
        query_embedding = self.embedder.encode([query])[0].tolist()
        # Fetch more candidates for better RRF pool (e.g., 3 * k)
        fetch_k = max(k * 3, 20)
        vector_results = self.vector_store.search(
            query_embedding=query_embedding,
            k=fetch_k,
            filter_metadata=filter_metadata,
        )

        # 2. BM25 Keyword Search
        bm25_results = self.bm25_index.search(
            query=query,
            k=fetch_k,
            filter_metadata=filter_metadata,
        )

        # 3. Reciprocal Rank Fusion (RRF)
        # RRF score = sum(1 / (rrf_k + rank_i)) for each method where the document appears
        rrf_scores: Dict[str, float] = {}
        doc_details: Dict[str, Dict[str, Any]] = {}
        vector_scores: Dict[str, float] = {}
        bm25_scores: Dict[str, float] = {}

        # Process vector ranks
        for rank, res in enumerate(vector_results):
            doc_id = res.id
            if doc_id not in doc_details:
                doc_details[doc_id] = {
                    "text": res.text,
                    "metadata": res.metadata,
                }
            vector_scores[doc_id] = res.score
            # RRF formula contribution
            rrf_scores[doc_id] = rrf_scores.get(doc_id, 0.0) + (1.0 / (rrf_k + rank + 1))

        # Process BM25 ranks
        for rank, res in enumerate(bm25_results):
            doc_id = res.id
            if doc_id not in doc_details:
                doc_details[doc_id] = {
                    "text": res.text,
                    "metadata": res.metadata,
                }
            bm25_scores[doc_id] = res.score
            rrf_scores[doc_id] = rrf_scores.get(doc_id, 0.0) + (1.0 / (rrf_k + rank + 1))

        # Sort documents by final RRF score descending
        sorted_docs = sorted(rrf_scores.items(), key=lambda x: x[1], reverse=True)[:k]

        results = []
        for doc_id, score in sorted_docs:
            details = doc_details[doc_id]
            results.append(
                HybridSearchResult(
                    id=doc_id,
                    text=details["text"],
                    metadata=details["metadata"],
                    score=score,
                    vector_score=vector_scores.get(doc_id),
                    bm25_score=bm25_scores.get(doc_id),
                )
            )

        return results
