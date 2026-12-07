"""Dashboard API endpoints."""
from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user
from app.db.models import Conversation, Document, DocumentStatus, User
from app.db.session import get_db
from app.schemas.document import DashboardStatsResponse

router = APIRouter(prefix="/dashboard", tags=["Dashboard"])


@router.get("/stats", response_model=DashboardStatsResponse)
async def get_dashboard_stats(
    current_user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)
):
    """Get dashboard statistics for the current user."""
    user_id = current_user.id

    # Total documents
    doc_count_result = await db.execute(
        select(func.count(Document.id)).where(Document.user_id == user_id)
    )
    total_documents = doc_count_result.scalar_one() or 0

    # Total pages and chunks
    sums_result = await db.execute(
        select(
            func.coalesce(func.sum(Document.pages), 0),
            func.coalesce(func.sum(Document.chunks), 0),
        ).where(Document.user_id == user_id)
    )
    total_pages, total_chunks = sums_result.one()

    # Total conversations
    conv_count_result = await db.execute(
        select(func.count(Conversation.id)).where(Conversation.user_id == user_id)
    )
    total_conversations = conv_count_result.scalar_one() or 0

    # Document status counts
    status_result = await db.execute(
        select(Document.status, func.count(Document.id))
        .where(Document.user_id == user_id)
        .group_by(Document.status)
    )
    status_counts = {status: count for status, count in status_result.all()}

    return DashboardStatsResponse(
        total_documents=total_documents,
        total_pages=int(total_pages),
        total_chunks=int(total_chunks),
        total_conversations=total_conversations,
        processing_documents=status_counts.get(DocumentStatus.PROCESSING, 0),
        ready_documents=status_counts.get(DocumentStatus.READY, 0),
        failed_documents=status_counts.get(DocumentStatus.FAILED, 0),
    )