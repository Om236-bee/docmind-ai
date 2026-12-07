export interface User {
  id: string
  email: string
  is_active: boolean
  created_at: string
}

export type DocumentStatus = 'uploaded' | 'processing' | 'ready' | 'failed'

export interface Document {
  id: string
  file_name: string
  file_size: number
  pages: number
  chunks: number
  status: DocumentStatus
  error: string | null
  created_at: string
}

export interface DashboardStats {
  total_documents: number
  total_pages: number
  total_chunks: number
  total_conversations: number
  processing_documents: number
  ready_documents: number
  failed_documents: number
}

export interface Message {
  id: string
  conversation_id: string
  role: 'user' | 'assistant' | 'system'
  content: string
  citations?: Citation[]
  created_at: string
}

export interface Citation {
  doc_id: string
  file_name: string
  page: number
  snippet: string
  score: number
}

export interface Conversation {
  id: string
  user_id: string
  title: string
  created_at: string
  document_ids?: string[]
  messages?: Message[]
}

export interface ChatRequest {
  query: string
  document_ids: string[]
  conversation_id?: string
}

export interface ChatResponse {
  answer: string
  citations: Citation[]
  conversation_id: string
  message_id: string
}

export interface SummarizeRequest {
  document_ids: string[]
  mode: 'short' | 'detailed' | 'key_points'
}

export interface SummarizeResponse {
  summary: string
  citations: Citation[]
}

export interface CompareRequest {
  document_ids: string[]
  aspects?: string[]
}

export interface CompareResponse {
  comparison: string
  table: ComparisonTableRow[]
  citations: Citation[]
}

export interface ComparisonTableRow {
  aspect: string
  [key: string]: string
}

export interface ExtractRequest {
  document_id: string
  schema?: Record<string, unknown>
}

export interface ExtractResponse {
  extraction: Record<string, unknown>
  citations: Citation[]
}

export interface SearchRequest {
  query: string
  document_ids?: string[]
  mode: 'semantic' | 'keyword' | 'hybrid'
}

export interface SearchResponse {
  results: SearchResult[]
}

export interface SearchResult {
  doc_id: string
  file_name: string
  page: number
  snippet: string
  score: number
}

export interface ReportExportRequest {
  type: 'summary' | 'comparison' | 'extraction'
  payload: Record<string, unknown>
}

export interface DocumentUploadResponse {
  id: string
  file_name: string
  file_size: number
  status: 'uploaded' | 'processing' | 'ready' | 'failed'
  message: string
}

export interface DocumentListResponse {
  documents: Document[]
  total: number
  page: number
  page_size: number
}