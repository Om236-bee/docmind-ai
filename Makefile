.PHONY: help up down build test lint migrate format clean logs

# Default target
help:
	@echo "DocuMind AI - Development Commands"
	@echo ""
	@echo "Docker Commands:"
	@echo "  make up          - Start all services (detached)"
	@echo "  make up-logs     - Start all services with logs"
	@echo "  make down        - Stop all services"
	@echo "  make build       - Build all Docker images"
	@echo "  make logs        - View logs from all services"
	@echo "  make logs-backend - View backend logs"
	@echo "  make logs-frontend - View frontend logs"
	@echo "  make logs-db     - View database logs"
	@echo ""
	@echo "Database Commands:"
	@echo "  make migrate     - Run database migrations"
	@echo "  make migrate-create - Create new migration"
	@echo "  make db-shell    - Open PostgreSQL shell"
	@echo ""
	@echo "Testing Commands:"
	@echo "  make test        - Run all tests"
	@echo "  make test-backend - Run backend tests"
	@echo "  make test-frontend - Run frontend tests"
	@echo "  make test-cov    - Run tests with coverage"
	@echo ""
	@echo "Code Quality:"
	@echo "  make lint        - Run all linters"
	@echo "  make lint-backend - Run backend linter (ruff)"
	@echo "  make lint-frontend - Run frontend linter (eslint)"
	@echo "  make format      - Format all code"
	@echo "  make format-backend - Format backend code (black)"
	@echo "  make format-frontend - Format frontend code (prettier)"
	@echo ""
	@echo "Development:"
	@echo "  make dev-backend  - Run backend locally (requires local DB/Redis)"
	@echo "  make dev-frontend - Run frontend locally"
	@echo "  make install-backend - Install backend dependencies"
	@echo "  make install-frontend - Install frontend dependencies"
	@echo ""
	@echo "Cleanup:"
	@echo "  make clean       - Remove all containers, volumes, and images"
	@echo "  make clean-volumes - Remove only volumes (data loss!)"

# Docker Commands
up:
	docker-compose up -d

up-logs:
	docker-compose up

down:
	docker-compose down

build:
	docker-compose build

logs:
	docker-compose logs -f

logs-backend:
	docker-compose logs -f backend

logs-frontend:
	docker-compose logs -f frontend

logs-db:
	docker-compose logs -f postgres

# Database Commands
migrate:
	docker-compose exec backend alembic upgrade head

migrate-create:
	@read -p "Migration message: " msg; \
	docker-compose exec backend alembic revision --autogenerate -m "$$msg"

db-shell:
	docker-compose exec postgres psql -U postgres -d documind

# Testing Commands
test: test-backend test-frontend

test-backend:
	docker-compose exec backend pytest -v

test-frontend:
	docker-compose exec frontend npm test -- --run

test-cov:
	docker-compose exec backend pytest --cov=app --cov-report=html --cov-report=term

# Code Quality
lint: lint-backend lint-frontend

lint-backend:
	docker-compose exec backend ruff check app/
	docker-compose exec backend black --check app/

lint-frontend:
	docker-compose exec frontend npm run lint

format: format-backend format-frontend

format-backend:
	docker-compose exec backend ruff check --fix app/
	docker-compose exec backend black app/

format-frontend:
	docker-compose exec frontend npx prettier --write src/

# Development (local)
dev-backend:
	cd backend && uvicorn app.main:app --reload --host 0.0.0.0 --port 8000

dev-frontend:
	cd frontend && npm run dev

install-backend:
	cd backend && pip install -r requirements.txt

install-frontend:
	cd frontend && npm install

# Cleanup
clean:
	docker-compose down -v --rmi all --remove-orphans

clean-volumes:
	docker-compose down -v