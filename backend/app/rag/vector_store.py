"""Vector store interface with ChromaDB implementation."""
from abc import ABC, abstractmethod
from typing import List, Dict, Any, Optional
from dataclasses import dataclass
import chromadb
from chromadb.config import Settings as ChromaSettings

from app.core.config import settings
from app.rag.embeddings import get_embedding_model


@dataclass
class SearchResult:
    """Result from vector search."""
    id: str
    text: str
    metadata: Dict[str, Any]
    score: float


class VectorStore(ABC):
    """Abstract base class for vector stores."""

    @abstractmethod
    def add_documents(
        self,
        ids: List[str],
        texts: List[str],
        metadatas: List[Dict[str, Any]],
        embeddings: Optional[List[List[float]]] = None,
    ) -> None:
        pass

    @abstractmethod
    def search(
        self,
        query_embedding: List[float],
        k: int,
        filter_metadata: Optional[Dict[str, Any]] = None,
    ) -> List[SearchResult]:
        pass

    @abstractmethod
    def delete(self, ids: List[str]) -> None:
        pass

    @abstractmethod
    def get_collection_stats(self) -> Dict[str, Any]:
        pass


class ChromaVectorStore(VectorStore):
    """ChromaDB implementation of VectorStore."""

    def __init__(self, collection_name: str):
        self.collection_name = collection_name
        self.client = chromadb.PersistentClient(
            path=settings.CHROMA_PERSIST_DIR,
            settings=ChromaSettings(
                anonymized_telemetry=False,
                allow_reset=True,
            ),
        )
        self.embedding_model = get_embedding_model()
        self._collection = None

    @property
    def collection(self):
        if self._collection is None:
            self._collection = self.client.get_or_create_collection(
                name=self.collection_name,
                metadata={"hnsw:space": "cosine"},
            )
        return self._collection

    def add_documents(
        self,
        ids: List[str],
        texts: List[str],
        metadatas: List[Dict[str, Any]],
        embeddings: Optional[List[List[float]]] = None,
    ) -> None:
        if embeddings is None:
            embeddings = self.embedding_model.encode(texts).tolist()

        self.collection.add(
            ids=ids,
            documents=texts,
            metadatas=metadatas,
            embeddings=embeddings,
        )

    def search(
        self,
        query_embedding: List[float],
        k: int,
        filter_metadata: Optional[Dict[str, Any]] = None,
    ) -> List[SearchResult]:
        where = filter_metadata if filter_metadata else None

        results = self.collection.query(
            query_embeddings=[query_embedding],
            n_results=k,
            where=where,
            include=["documents", "metadatas", "distances"],
        )

        search_results = []
        if results["ids"] and results["ids"][0]:
            for i, doc_id in enumerate(results["ids"][0]):
                search_results.append(SearchResult(
                    id=doc_id,
                    text=results["documents"][0][i],
                    metadata=results["metadatas"][0][i],
                    score=1.0 - results["distances"][0][i],  # Convert distance to similarity
                ))

        return search_results

    def delete(self, ids: List[str]) -> None:
        self.collection.delete(ids=ids)

    def get_collection_stats(self) -> Dict[str, Any]:
        count = self.collection.count()
        return {"document_count": count, "collection_name": self.collection_name}


def get_user_vector_store(user_id: str) -> ChromaVectorStore:
    """Get vector store for a specific user."""
    collection_name = f"{settings.CHROMA_COLLECTION_PREFIX}{user_id}"
    return ChromaVectorStore(collection_name)


def get_vector_store() -> ChromaVectorStore:
    """Get the default vector store (uses a default collection)."""
    collection_name = f"{settings.CHROMA_COLLECTION_PREFIX}default"
    return ChromaVectorStore(collection_name)