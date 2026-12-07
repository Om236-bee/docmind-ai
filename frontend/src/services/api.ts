import axios from 'axios'
import type { Document, DocumentListResponse, DocumentUploadResponse, DashboardStats } from '../types'

export const api = axios.create({
  baseURL: '/api/v1',
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 30000,
})

// Request interceptor for adding auth token
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('accessToken')
    if (token) {
      config.headers.Authorization = `Bearer ${token}`
    }
    return config
  },
  (error) => Promise.reject(error)
)

// Response interceptor for handling token refresh
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config

    if (error.response?.status === 401 && !originalRequest._retry) {
      originalRequest._retry = true

      try {
        const refreshToken = localStorage.getItem('refreshToken')
        if (refreshToken) {
          const response = await axios.post('/api/v1/auth/refresh', {
            refresh_token: refreshToken,
          })

          const { access_token, refresh_token } = response.data
          localStorage.setItem('accessToken', access_token)
          localStorage.setItem('refreshToken', refresh_token)

          originalRequest.headers.Authorization = `Bearer ${access_token}`
          return api(originalRequest)
        }
      } catch {
        // Refresh failed, clear auth and redirect
        localStorage.removeItem('accessToken')
        localStorage.removeItem('refreshToken')
        localStorage.removeItem('auth-storage')
        window.location.href = '/login'
      }
    }

    return Promise.reject(error)
  }
)

// Document API
export const documentApi = {
  upload: (file: File): Promise<DocumentUploadResponse> => {
    const formData = new FormData()
    formData.append('file', file)
    return api.post('/documents/upload', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 60000, // Longer timeout for uploads
    }).then(res => res.data)
  },

  list: (params?: { page?: number; page_size?: number; status_filter?: string }): Promise<DocumentListResponse> => {
    return api.get('/documents', { params }).then(res => res.data)
  },

  get: (documentId: string): Promise<Document> => {
    return api.get(`/documents/${documentId}`).then(res => res.data)
  },

  delete: (documentId: string): Promise<void> => {
    return api.delete(`/documents/${documentId}`).then(res => res.data)
  },

  getStatus: (documentId: string): Promise<{ id: string; status: string; error: string | null; pages: number; chunks: number }> => {
    return api.get(`/documents/${documentId}/status`).then(res => res.data)
  },
}

// Dashboard API
export const dashboardApi = {
  getStats: (): Promise<DashboardStats> => {
    return api.get('/dashboard/stats').then(res => res.data)
  },
}

// Chat API (SSE streaming)
export interface ChatCitation {
  id: string
  document_id: string | null
  file_name: string
  page_start: number
  page_end: number
  chunk_index: number | null
  score: number
  snippet: string
}

export interface ChatStreamCallbacks {
  onMetadata?: (conversationId: string, citations: ChatCitation[]) => void
  onContent?: (delta: string) => void
  onDone?: (messageId: string) => void
  onError?: (error: string) => void
}

export const chatApi = {
  streamMessage: async (
    query: string,
    conversationId: string | null,
    documentId: string | null,
    callbacks: ChatStreamCallbacks
  ): Promise<void> => {
    
const authStorage = localStorage.getItem('auth-storage')
let token: string | null = null

try {
  token = authStorage
    ? JSON.parse(authStorage)?.state?.accessToken ?? null
    : null
} catch {
  token = null
}

if (!token) {
  callbacks.onError?.('No auth token found. Please log in again.')
  return
}


    const response = await fetch('/api/v1/chat/stream', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        query,
        conversation_id: conversationId,
        document_id: documentId,
      }),
    })

    if (!response.ok) {
      const text = await response.text().catch(() => '')
      callbacks.onError?.(`Chat request failed (${response.status}): ${text}`)
      return
    }

    const reader = response.body?.getReader()
    if (!reader) {
      callbacks.onError?.('No response body')
      return
    }

    const decoder = new TextDecoder()
    let buffer = ''

    try {
      while (true) {
        const { done, value } = await reader.read()
        if (done) break

        buffer += decoder.decode(value, { stream: true })
        const lines = buffer.split('\n')
        buffer = lines.pop() || ''

        for (const line of lines) {
          const trimmed = line.trim()
          if (!trimmed.startsWith('data: ')) continue
          try {
            const payload = JSON.parse(trimmed.slice(6))
            if (payload.type === 'metadata') {
              callbacks.onMetadata?.(payload.conversation_id, payload.citations || [])
            } else if (payload.type === 'content') {
              callbacks.onContent?.(payload.delta)
            } else if (payload.type === 'done') {
              callbacks.onDone?.(payload.message_id)
            }
          } catch {
            // skip malformed JSON lines
          }
        }
      }
    } catch (err: any) {
      callbacks.onError?.(err.message || 'Stream failed')
    }
  },

  listConversations: () => api.get('/chat/conversations').then(res => res.data),

  getConversationMessages: (conversationId: string) =>
    api.get(`/chat/conversations/${conversationId}/messages`).then(res => res.data),
}