"""Chat API endpoints for RAG interaction with streaming SSE support."""
from typing import List, Optional, Dict, Any
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, status
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select

from app.api.deps import get_current_user
from app.db.models import User, Conversation, Message
from app.db.session import get_db
from app.services.rag_chat import RAGChatService

router = APIRouter(prefix="/chat", tags=["chat"])


class ChatMessageRequest(BaseModel):
    query: str = Field(..., min_length=1, description="User question or prompt")
    conversation_id: Optional[UUID] = Field(None, description="Optional conversation ID to continue")
    document_id: Optional[str] = Field(None, description="Optional document ID focus")


class MessageResponse(BaseModel):
    id: UUID
    role: str
    content: str
    sources: Optional[List[Dict[str, Any]]] = None
    created_at: str


class ConversationResponse(BaseModel):
    id: UUID
    title: str
    created_at: str
    updated_at: str


@router.post("/stream")
async def chat_stream(
    payload: ChatMessageRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """
    Stream RAG chat response using Server-Sent Events (SSE).
    Yields chunks: `data: {"type": "metadata" | "content" | "done", ...}`.
    """
    chat_service = RAGChatService(db=db, user_id=str(current_user.id))

    return StreamingResponse(
        chat_service.generate_response_stream(
            query=payload.query,
            conversation_id=payload.conversation_id,
            document_id=payload.document_id,
        ),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )


@router.get("/conversations", response_model=List[ConversationResponse])
async def list_conversations(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """List all user conversations."""
    result = await db.execute(
        select(Conversation)
        .where(Conversation.user_id == current_user.id)
        .order_by(Conversation.updated_at.desc())
    )
    conversations = result.scalars().all()
    return [
        ConversationResponse(
            id=c.id,
            title=c.title,
            created_at=c.created_at.isoformat(),
            updated_at=c.updated_at.isoformat(),
        )
        for c in conversations
    ]


@router.get("/conversations/{conversation_id}/messages", response_model=List[MessageResponse])
async def get_conversation_messages(
    conversation_id: UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Get message history for a conversation."""
    result = await db.execute(
        select(Conversation).where(
            Conversation.id == conversation_id,
            Conversation.user_id == current_user.id,
        )
    )
    conv = result.scalar_one_or_none()
    if not conv:
        raise HTTPException(status_code=404, detail="Conversation not found")

    result = await db.execute(
        select(Message)
        .where(Message.conversation_id == conversation_id)
        .order_by(Message.created_at.asc())
    )
    messages = result.scalars().all()
    return [
        MessageResponse(
            id=m.id,
            role=m.role if m.role else "assistant",
            content=m.content,
            sources=m.citations,
            created_at=m.created_at.isoformat(),
        )
        for m in messages
    ]
