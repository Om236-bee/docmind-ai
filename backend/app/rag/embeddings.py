
"""Embeddings module using lazy-loaded sentence-transformers."""
from typing import List, Optional

import numpy as np
from sentence_transformers import SentenceTransformer

from app.core.config import settings


class EmbeddingModel:
    """Singleton wrapper for sentence-transformers model."""

    _instance: Optional["EmbeddingModel"] = None
    _model: Optional[SentenceTransformer] = None

    def __new__(cls):
        if cls._instance is None:
            cls._instance = super().__new__(cls)
        return cls._instance

    def __init__(self):
        # Do not load the model during initialization.
        pass

    def _load_model(self):
        """Load the model only when it is first needed."""
        if self._model is None:
            self._model = SentenceTransformer(
                settings.EMBEDDING_MODEL,
                device=settings.EMBEDDING_DEVICE,
            )

    def encode(
        self,
        texts: List[str],
        batch_size: int = 8,
        show_progress_bar: bool = False,
    ) -> np.ndarray:
        """Encode texts to embeddings."""
        self._load_model()

        return self._model.encode(
            texts,
            batch_size=batch_size,
            show_progress_bar=show_progress_bar,
            convert_to_numpy=True,
            normalize_embeddings=True,
        )

    def encode_single(self, text: str) -> np.ndarray:
        """Encode a single text."""
        return self.encode([text])[0]

    @property
    def dimension(self) -> int:
        """Get embedding dimension."""
        self._load_model()
        return self._model.get_sentence_embedding_dimension()


def get_embedding_model() -> EmbeddingModel:
    """Get the singleton embedding model instance."""
    return EmbeddingModel()


def get_embedder() -> EmbeddingModel:
    """Backward-compatible alias."""
    return get_embedding_model()
