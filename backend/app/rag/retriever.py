"""Hybrid retriever combining vector and BM25 search with RRF."""
from typing import List, Dict, Any, Optional
from dataclasses import dataclass

from app.core.config import settings
from app.rag.vector_store import get_user_vector_store, SearchResult as VectorSearchResult
from app.rag.bm25 import get_user_bm25_index, BM25Result
from app.rag.embeddings import get_embedding_model


@dataclass
class RetrievalResult:
    """Final retrieval result after RRF fusion."""
    id: str
    text: str
    metadata: Dict[str, Any]
    score: float
    source: str  # 'vector', 'bm25', or 'both'


def reciprocal_rank_fusion(
    vector_results: List[VectorSearchResult],
    bm25_results: List[BM25Result],
    k: int = 60,
) -> List[RetrievalResult]:
    """
    Combine vector and BM25 results using Reciprocal Rank Fusion.

    RRF formula: score = sum(1 / (k + rank)) for each result list
    """
    # Create rank maps
    vector_ranks = {result.id: rank + 1 for rank, result in enumerate(vector_results)}
    bm25_ranks = {result.id: rank + 1 for rank, result in enumerate(bm25_results)}

    # All unique IDs
    all_ids = set(vector_ranks.keys()) | set(bm25_ranks.keys())

    # Calculate RRF scores
    fused_results = []
    for doc_id in all_ids:
        vector_rank = vector_ranks.get(doc_id)
        bm25_rank = bm25_ranks.get(doc_id)

        score = 0.0
        source = ""

        if vector_rank:
            score += 1.0 / (k + vector_rank)
            source = "vector"
        if bm25_rank:
            score += 1.0 / (k + bm25_rank)
            source = "bm25" if not source else "both"

        # Get metadata and text from either source
        if vector_rank:
            vec_result = next(r for r in vector_results if r.id == doc_id)
            text = vec_result.text
            metadata = vec_result.metadata
        else:
            bm25_result = next(r for r in bm25_results if r.id == doc_id)
            text = bm25_result.text
            metadata = bm25_result.metadata

        fused_results.append(RetrievalResult(
            id=doc_id,
            text=text,
            metadata=metadata,
            score=score,
            source=source,
        ))

    # Sort by score descending
    fused_results.sort(key=lambda x: x.score, reverse=True)

    return fused_results


class HybridRetriever:
    """Hybrid retriever combining vector and BM25 search."""

    def __init__(self, user_id: str):
        self.user_id = user_id
        self.vector_store = get_user_vector_store(user_id)
        self.bm25_index = get_user_bm25_index(user_id)
        self.embedding_model = get_embedding_model()

    def search(
        self,
        query: str,
        document_ids: Optional[List[str]] = None,
        top_k: Optional[int] = None,
        mode: str = "hybrid",  # 'vector', 'bm25', 'hybrid'
    ) -> List[RetrievalResult]:
        """Search for relevant chunks."""
        k = top_k or settings.TOP_K_FINAL
        vector_k = settings.TOP_K_VECTOR
        bm25_k = settings.TOP_K_BM25

        # Build metadata filter
        filter_metadata = {"user_id": self.user_id}
        if document_ids:
            filter_metadata["document_id"] = {"$in": document_ids}

        # Vector search
        vector_results = []
        if mode in ("vector", "hybrid"):
            query_embedding = self.embedding_model.encode_single(query)
            vector_results = self.vector_store.search(
                query_embedding=query_embedding.tolist(),
                k=vector_k,
                filter_metadata=filter_metadata,
            )

        # BM25 search
        bm25_results = []
        if mode in ("bm25", "hybrid"):
            bm25_results = self.bm25_index.search(
                query=query,
                k=bm25_k,
                filter_metadata=filter_metadata,
            )

        # Combine results
        if mode == "vector":
            return [
                RetrievalResult(
                    id=r.id,
                    text=r.text,
                    metadata=r.metadata,
                    score=r.score,
                    source="vector",
                )
                for r in vector_results[:k]
            ]
        elif mode == "bm25":
            return [
                RetrievalResult(
                    id=r.id,
                    text=r.text,
                    metadata=r.metadata,
                    score=r.score,
                    source="bm25",
                )
                for r in bm25_results[:k]
            ]
        else:
            # Hybrid with RRF
            fused = reciprocal_rank_fusion(vector_results, bm25_results)
            return fused[:k]

    def add_documents(
        self,
        ids: List[str],
        texts: List[str],
        metadatas: List[Dict[str, Any]],
    ) -> None:
        """Add documents to both indexes."""
        # Generate embeddings
        embeddings = self.embedding_model.encode(texts).tolist()

        # Add to vector store
        self.vector_store.add_documents(ids, texts, metadatas, embeddings)

        # Add to BM25 index
        self.bm25_index.add_documents(ids, texts, metadatas)

    def delete_documents(self, ids: List[str]) -> None:
        """Delete documents from both indexes."""
        self.vector_store.delete(ids)
        self.bm25_index.delete(ids)