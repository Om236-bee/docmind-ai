"""Pydantic schemas for authentication and users."""
from typing import Optional
from pydantic import BaseModel, EmailStr, Field


class UserBase(BaseModel):
    """Base user schema."""

    email: EmailStr


class UserCreate(UserBase):
    """User registration schema."""

    password: str = Field(..., min_length=8, description="Password (min 8 characters)")


class UserLogin(UserBase):
    """User login schema."""

    password: str


class UserResponse(UserBase):
    """User response schema."""

    id: str
    is_active: bool
    created_at: str

    class Config:
        from_attributes = True


class TokenResponse(BaseModel):
    """Token response schema."""

    access_token: str
    refresh_token: str
    token_type: str = "bearer"


class TokenRefreshRequest(BaseModel):
    """Token refresh request schema."""

    refresh_token: str