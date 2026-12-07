Completed: RAG pipeline module imports fixed and end-to-end document processing verified.

## Changes Summary

**6 files modified** to resolve the ImportError and enable complete document processing:

1. `backend/app/rag/chunker.py` - Added `chunk_pages()` wrapper calling `create_chunks()`
2. `backend/app/rag/embeddings.py` - Added `get_embedder()` alias for `get_embedding_model()`
3. `backend/app/rag/vector_store.py` - Added `get_vector_store()` function
4. `backend/app/rag/bm25.py` - Added `get_bm25_index()` function
5. `backend/app/services/document_processor.py` - Refactored imports and pipeline to use user-specific ChromaDB/BM25 indexes, fixed logger formatting
6. `backend/.env` - Fixed CHROMA_PERSIST_DIR and UPLOAD_DIR to local paths

## Pipeline Verified

Full end-to-end flow confirmed working:
- PDF upload → status polling → Celery background processing → document marked READY
- Pages and chunks counts populated correctly
- Per-user vector store and BM25 index creation working