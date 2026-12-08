
"""Embeddings module using lazy-loaded sentence-transformers."""

from typing import List, Optional, TYPE_CHECKING

import numpy as np

from app.core.config import settings

if TYPE_CHECKING:
    from sentence_transformers import SentenceTransformer


class EmbeddingModel:
    """Singleton wrapper for sentence-transformers model."""

    _instance: Optional["EmbeddingModel"] = None
    _model: Optional["SentenceTransformer"] = None

    def __new__(cls):
        if cls._instance is None:
            cls._instance = super().__new__(cls)
        return cls._instance

    def __init__(self):
        pass

    def _load_model(self):
        """Import and load the model only when needed."""
        if self._model is None:
            from sentence_transformers import SentenceTransformer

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
    return EmbeddingModel()


def get_embedder() -> EmbeddingModel:
    return get_embedding_model()
