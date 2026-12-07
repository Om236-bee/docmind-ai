"""Search API endpoints for hybrid search."""
from typing import List, Optional, Dict, Any
from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user
from app.db.models import User
from app.db.session import get_db
from app.rag.hybrid_search import HybridSearchService

router = APIRouter(prefix="/search", tags=["search"])


class SearchQuery(BaseModel):
    query: str = Field(..., min_length=1, description="Search query string")
    k: int = Field(5, ge=1, le=50, description="Number of results to return")
    document_id: Optional[str] = Field(None, description="Optional document ID filter")


class SearchResultItem(BaseModel):
    id: str
    text: str
    metadata: Dict[str, Any]
    score: float
    vector_score: Optional[float] = None
    bm25_score: Optional[float] = None


class SearchResponse(BaseModel):
    query: str
    results: List[SearchResultItem]
    total: int


@router.post("/", response_model=SearchResponse)
async def search_documents(
    payload: SearchQuery,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """
    Perform hybrid search (Vector + BM25 with RRF) across the user's documents.
    """
    try:
        search_service = HybridSearchService(str(current_user.id))

        filter_metadata = None
        if payload.document_id:
            filter_metadata = {"document_id": payload.document_id}

        results = search_service.search(
            query=payload.query,
            k=payload.k,
            filter_metadata=filter_metadata,
        )

        items = [
            SearchResultItem(
                id=res.id,
                text=res.text,
                metadata=res.metadata,
                score=res.score,
                vector_score=res.vector_score,
                bm25_score=res.bm25_score,
            )
            for res in results
        ]

        return SearchResponse(
            query=payload.query,
            results=items,
            total=len(items),
        )
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Search failed: {str(e)}",
        )
