# DocuMind AI

### Intelligent Document Understanding & Retrieval-Augmented Generation Platform

DocuMind AI is an AI-powered document intelligence platform designed to simplify how users interact with documents. By leveraging Retrieval-Augmented Generation (RAG), vector search, and Large Language Models (LLMs), the platform enables users to retrieve relevant information and generate context-aware responses from their documents.

Instead of manually searching through lengthy documents, users can interact with their content through an intelligent conversational interface.

---

## Overview

DocuMind AI combines modern AI technologies with a scalable backend architecture to deliver an intelligent document processing and question-answering experience.

The platform integrates document retrieval, semantic search, vector embeddings, and Gemini-powered response generation to provide relevant and context-aware answers.

## Key Features

- **AI-Powered Document Interaction:** Interact with document content using natural language.
- **Retrieval-Augmented Generation (RAG):** Retrieve relevant document context before generating responses.
- **Semantic Search:** Find relevant information based on contextual similarity.
- **Vector Database Integration:** Store and retrieve document embeddings using ChromaDB.
- **LLM Integration:** Leverage Google's Gemini API for AI-powered response generation.
- **Asynchronous Processing:** Use Celery and Redis for background task execution.
- **Persistent Storage:** PostgreSQL integration for structured application data.
- **Modern User Interface:** React-based frontend powered by Vite.

## System Architecture

```text
                 USER
                   |
                   v
          REACT + VITE FRONTEND
                   |
                   v
             FASTAPI BACKEND
                   |
          +--------+--------+
          |                 |
          v                 v
    DOCUMENT PROCESSING   API SERVICES
          |
          v
     TEXT EXTRACTION
          |
          v
     CHUNKING & EMBEDDING
          |
          v
       CHROMADB
     (Vector Storage)
          |
          v
      SEMANTIC RETRIEVAL
          |
          v
       GEMINI API
          |
          v
    CONTEXTUAL RESPONSE
          |
          v
         USER

   REDIS + CELERY
   (Background Tasks)

   POSTGRESQL
   (Structured Data)
```

## Technology Stack

| Component | Technology |
|---|---|
| Frontend | React.js, Vite |
| Backend | Python, FastAPI |
| AI / LLM | Google Gemini API |
| RAG Architecture | Retrieval-Augmented Generation |
| Vector Database | ChromaDB |
| Relational Database | PostgreSQL |
| Task Queue | Celery |
| Message Broker / Cache | Redis |
| Database Migrations | Alembic |
| Containerization | Docker, Docker Compose |

## Project Structure

```text
DocuMind-AI/
│
├── backend/
│   ├── app/
│   ├── tests/
│   ├── alembic/
│   ├── rag_chat.py
│   └── .env
│
├── frontend/
│   ├── src/
│   ├── public/
│   └── package.json
│
├── app/
├── alembic/
├── tests/
│
├── chroma_data/
├── uploads/
│
├── docker-compose.yml
├── Dockerfile
├── Makefile
├── alembic.ini
│
└── README.md
```

*Note: Adjust this structure to match the final repository organization.*

## Getting Started

Follow these instructions to run DocuMind AI locally.

### Prerequisites

Ensure that you have installed:

- Python 3.10+
- Node.js and npm
- PostgreSQL
- Redis
- Docker and Docker Compose
- Google Gemini API Key

### 1. Clone the Repository

```bash
git clone <YOUR_GITHUB_REPOSITORY_URL>
cd DocuMind-AI
```

### 2. Configure Environment Variables

Create a `.env` file inside the backend directory.

```env
GEMINI_API_KEY=your_gemini_api_key
GEMINI_MODEL=your_supported_gemini_model

SECRET_KEY=your_secure_secret_key
DEBUG=true

CELERY_BROKER_URL=redis://localhost:6379/0
CELERY_RESULT_BACKEND=redis://localhost:6379/0
```

Configure the remaining database and service variables required by your backend settings.

Get your Gemini API key from:

https://aistudio.google.com/apikey

**Security:** Never commit `.env` files, API keys, or other credentials to GitHub.

### 3. Start Infrastructure

Using Docker Compose:

```bash
docker compose up -d
```

Verify running containers:

```bash
docker ps
```

### 4. Run Database Migrations

```bash
make migrate
```

### 5. Start the Backend

```bash
make dev-backend
```

### 6. Start the Frontend

Open another terminal:

```bash
make dev-frontend
```

Access the application through the local frontend URL displayed in your terminal.

## Application Services

| Service | Port |
|---|---:|
| Frontend | 5173 |
| FastAPI Backend | 8000 |
| ChromaDB | 8001 |
| PostgreSQL | Configured in Docker Compose |
| Redis | 6379 |

## Environment Configuration

The application requires environment variables for AI integration, database connectivity, authentication, and background processing.

Keep all sensitive credentials in environment files and use environment-specific configurations for development and production.

## Future Enhancements

- Advanced multi-document retrieval.
- Improved hybrid search and reranking.
- Document summarization and insights.
- Source-grounded responses with citations.
- Multi-user authentication and authorization.
- Conversation history and session management.
- Production-ready cloud deployment.
- Advanced RAG evaluation and monitoring.

## Contributing

Contributions, suggestions, and improvements are welcome.

1. Fork the repository.
2. Create a feature branch.
3. Commit your changes.
4. Push your branch.
5. Open a Pull Request.

## Security

If you discover a security vulnerability, please report it responsibly rather than publishing sensitive details.

## License

This project is currently under development. Add an appropriate open-source license before distributing it publicly.

---

<div align="center">

**DocuMind AI**

*Transforming Documents into Knowledge.*

Built with AI, RAG, and modern software engineering.

</div>
