"""BM25 keyword search implementation using rank-bm25."""
from typing import List, Dict, Any, Optional
from dataclasses import dataclass
import pickle
import os
from pathlib import Path

from rank_bm25 import BM25Okapi

from app.core.config import settings


@dataclass
class BM25Result:
    """Result from BM25 search."""
    id: str
    text: str
    metadata: Dict[str, Any]
    score: float


class BM25Index:
    """BM25 index for keyword search."""

    def __init__(self, index_path: str):
        self.index_path = Path(index_path)
        self.index_path.mkdir(parents=True, exist_ok=True)
        self.bm25: Optional[BM25Okapi] = None
        self.documents: List[str] = []
        self.metadatas: List[Dict[str, Any]] = []
        self.ids: List[str] = []
        self._load()

    def _get_index_file(self) -> Path:
        return self.index_path / "bm25_index.pkl"

    def _get_docs_file(self) -> Path:
        return self.index_path / "bm25_docs.pkl"

    def _load(self):
        """Load index from disk."""
        index_file = self._get_index_file()
        docs_file = self._get_docs_file()

        if index_file.exists() and docs_file.exists():
            try:
                with open(index_file, "rb") as f:
                    self.bm25 = pickle.load(f)
                with open(docs_file, "rb") as f:
                    data = pickle.load(f)
                    self.documents = data["documents"]
                    self.metadatas = data["metadatas"]
                    self.ids = data["ids"]
            except Exception:
                # Corrupted index, start fresh
                self.bm25 = None
                self.documents = []
                self.metadatas = []
                self.ids = []

    def _save(self):
        """Save index to disk."""
        index_file = self._get_index_file()
        docs_file = self._get_docs_file()

        with open(index_file, "wb") as f:
            pickle.dump(self.bm25, f)

        with open(docs_file, "wb") as f:
            pickle.dump({
                "documents": self.documents,
                "metadatas": self.metadatas,
                "ids": self.ids,
            }, f)

    def add_documents(
        self,
        ids: List[str],
        texts: List[str],
        metadatas: List[Dict[str, Any]],
    ) -> None:
        """Add documents to the index."""
        # Tokenize texts
        tokenized_texts = [text.lower().split() for text in texts]

        # Add to existing documents
        self.ids.extend(ids)
        self.documents.extend(texts)
        self.metadatas.extend(metadatas)

        # Rebuild index
        all_tokenized = [doc.lower().split() for doc in self.documents]
        self.bm25 = BM25Okapi(all_tokenized)

        # Save
        self._save()

    def search(
        self,
        query: str,
        k: int,
        filter_metadata: Optional[Dict[str, Any]] = None,
    ) -> List[BM25Result]:
        """Search using BM25."""
        if not self.bm25 or not self.documents:
            return []

        tokenized_query = query.lower().split()
        scores = self.bm25.get_scores(tokenized_query)

        # Get top k indices
        top_indices = sorted(range(len(scores)), key=lambda i: scores[i], reverse=True)[:k]

        results = []
        for idx in top_indices:
            # Apply metadata filter if provided
            if filter_metadata:
                match = True
                for key, value in filter_metadata.items():
                    if self.metadatas[idx].get(key) != value:
                        match = False
                        break
                if not match:
                    continue

            results.append(BM25Result(
                id=self.ids[idx],
                text=self.documents[idx],
                metadata=self.metadatas[idx],
                score=float(scores[idx]),
            ))

        return results

    def delete(self, ids: List[str]) -> None:
        """Delete documents from index."""
        # Find indices to remove
        id_to_idx = {doc_id: i for i, doc_id in enumerate(self.ids)}
        indices_to_remove = [id_to_idx[doc_id] for doc_id in ids if doc_id in id_to_idx]

        if not indices_to_remove:
            return

        # Remove in reverse order to maintain indices
        for idx in sorted(indices_to_remove, reverse=True):
            self.ids.pop(idx)
            self.documents.pop(idx)
            self.metadatas.pop(idx)

        # Rebuild index
        if self.documents:
            all_tokenized = [doc.lower().split() for doc in self.documents]
            self.bm25 = BM25Okapi(all_tokenized)
        else:
            self.bm25 = None

        self._save()

    def get_stats(self) -> Dict[str, Any]:
        """Get index statistics."""
        return {
            "document_count": len(self.documents),
            "index_path": str(self.index_path),
        }


def get_user_bm25_index(user_id: str) -> BM25Index:
    """Get BM25 index for a specific user."""
    index_path = Path(settings.CHROMA_PERSIST_DIR) / f"bm25_{user_id}"
    return BM25Index(str(index_path))


def get_bm25_index() -> BM25Index:
    """Get the default BM25 index (uses a default path)."""
    index_path = Path(settings.CHROMA_PERSIST_DIR) / "bm25_default"
    return BM25Index(str(index_path))