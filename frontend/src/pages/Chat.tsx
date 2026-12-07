import { useState, useEffect, useRef, useCallback } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import {
  Send,
  Plus,
  Paperclip,
  MessageSquare,
  FileText,
  ChevronDown,
  ChevronUp,
  Loader2,
  AlertCircle,
  PanelLeft,
  X,
} from 'lucide-react'
import { chatApi, documentApi, type ChatCitation } from '../services/api'
import type { Document } from '../types'
import { formatPageRange, formatRelativeTime, formatScorePercent } from '../utils/format'
import { Button } from '../components/ui/Button'
import { Select } from '../components/ui/Input'
import { CitationTag } from '../components/ui/Badge'
import { MarkdownRenderer } from '../components/ui/MarkdownRenderer'

interface ChatMessage {
  role: 'user' | 'assistant'
  content: string
  citations?: ChatCitation[]
  created_at: string
}

interface ConversationItem {
  id: string
  title: string
  created_at: string
  updated_at?: string
}

const starterPrompts = [
  'Summarize the main conclusions and key dates across my documents',
  'What risks, caveats, or open questions are mentioned?',
  'List all named entities, metrics, and figures with page citations',
]

export function Chat() {
  const [searchParams, setSearchParams] = useSearchParams()
  const queryClient = useQueryClient()

  const initialConvId = searchParams.get('conversation')
  const initialDocId = searchParams.get('doc')

  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [query, setQuery] = useState('')
  const [conversationId, setConversationId] = useState<string | null>(initialConvId)
  const [documentId, setDocumentId] = useState<string | null>(initialDocId)
  const [loading, setLoading] = useState(false)
  const [historyLoading, setHistoryLoading] = useState(false)
  const [uploadingFile, setUploadingFile] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [showSidebar, setShowSidebar] = useState(false)
  const [expandedCitations, setExpandedCitations] = useState<Record<number, boolean>>({})

  const messagesEndRef = useRef<HTMLDivElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const { data: conversations = [], refetch: refetchConversations } = useQuery({
    queryKey: ['conversations'],
    queryFn: async () => {
      const data = await chatApi.listConversations()
      return (Array.isArray(data) ? data : []) as ConversationItem[]
    },
  })

  const { data: readyDocuments = [] } = useQuery({
    queryKey: ['documents', 'ready-chat'],
    queryFn: async () => {
      const response = await documentApi.list({ page: 1, page_size: 100 })
      return response.documents.filter((d: Document) => d.status === 'ready')
    },
  })

  const scrollToBottom = useCallback(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [])

  useEffect(() => {
    scrollToBottom()
  }, [messages, scrollToBottom])

  useEffect(() => {
    if (!conversationId) return
    let active = true
    setHistoryLoading(true)
    setError(null)
    chatApi
      .getConversationMessages(conversationId)
      .then((data: any[]) => {
        if (!active) return
        const formatted: ChatMessage[] = data.map((m: any) => ({
          role: m.role === 'user' ? 'user' : 'assistant',
          content: m.content || '',
          citations: m.sources || [],
          created_at: m.created_at || '',
        }))
        setMessages(formatted)
      })
      .catch((err: any) => {
        if (!active) return
        setError(err.response?.data?.detail || 'Failed to load conversation messages')
      })
      .finally(() => {
        if (active) setHistoryLoading(false)
      })
    return () => {
      active = false
    }
  }, [conversationId])

  const startNewThread = () => {
    setConversationId(null)
    setMessages([])
    setError(null)
    setExpandedCitations({})
    const next = new URLSearchParams(searchParams)
    next.delete('conversation')
    setSearchParams(next, { replace: true })
    setShowSidebar(false)
  }

  const selectConversation = (id: string) => {
    setConversationId(id)
    setExpandedCitations({})
    const next = new URLSearchParams(searchParams)
    next.set('conversation', id)
    setSearchParams(next, { replace: true })
    setShowSidebar(false)
  }

  const handleAttachPdf = async (file: File) => {
    if (file.type !== 'application/pdf') {
      toast.error('Only PDF files are supported')
      return
    }
    if (file.size > 25 * 1024 * 1024) {
      toast.error('File size must be under 25 MB')
      return
    }

    setUploadingFile(true)
    try {
      const uploaded = await documentApi.upload(file)
      toast.success(`${uploaded.file_name} uploaded — indexing now`)
      queryClient.invalidateQueries({ queryKey: ['documents'] })
      queryClient.invalidateQueries({ queryKey: ['dashboardStats'] })

      // Poll briefly until ready so user can query it right away
      let attempts = 0
      const poll = setInterval(async () => {
        attempts += 1
        try {
          const status = await documentApi.getStatus(uploaded.id)
          if (status.status === 'ready') {
            clearInterval(poll)
            setDocumentId(uploaded.id)
            queryClient.invalidateQueries({ queryKey: ['documents', 'ready-chat'] })
            toast.success(`${uploaded.file_name} is ready for questions`)
            setUploadingFile(false)
          } else if (status.status === 'failed' || attempts >= 20) {
            clearInterval(poll)
            setUploadingFile(false)
          }
        } catch {
          clearInterval(poll)
          setUploadingFile(false)
        }
      }, 2000)
    } catch (err: any) {
      toast.error(err.response?.data?.detail || 'Upload failed')
      setUploadingFile(false)
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = ''
    }
  }

  const sendMessage = async (overrideText?: string) => {
    const text = (overrideText ?? query).trim()
    if (!text || loading) return

    const userMessage: ChatMessage = {
      role: 'user',
      content: text,
      created_at: new Date().toISOString(),
    }
    setMessages((prev) => [...prev, userMessage])
    if (!overrideText) setQuery('')
    setLoading(true)
    setError(null)

    let addedAssistant = false

    try {
      await chatApi.streamMessage(text, conversationId, documentId, {
        onMetadata: (convId, citations) => {
          setConversationId(convId)
          addedAssistant = true
          setMessages((prev) => [
            ...prev,
            {
              role: 'assistant',
              content: '',
              citations,
              created_at: new Date().toISOString(),
            },
          ])
        },
        onContent: (delta) => {
          setMessages((prev) => {
            const last = prev[prev.length - 1]
            if (!last || last.role !== 'assistant') return prev
            const updated = [...prev]
            updated[updated.length - 1] = { ...last, content: last.content + delta }
            return updated
          })
        },
        onDone: () => {
          setLoading(false)
          refetchConversations()
          queryClient.invalidateQueries({ queryKey: ['dashboardStats'] })
        },
        onError: (err) => {
          setError(err)
          setLoading(false)
          if (addedAssistant) {
            setMessages((prev) => prev.slice(0, -1))
          }
        },
      })
    } catch (err: any) {
      setError(err.response?.data?.detail || 'Failed to send message')
      setLoading(false)
      if (addedAssistant) {
        setMessages((prev) => prev.slice(0, -1))
      }
    }
  }

  const activeDoc = readyDocuments.find((d) => d.id === documentId)
  const activeConversation = conversations.find((c) => c.id === conversationId)

  return (
    <div className="animate-fade-enter h-[calc(100vh-7.5rem)] min-h-[540px] flex rounded-xl border border-border bg-card overflow-hidden relative">
      {/* Mobile history backdrop */}
      {showSidebar && (
        <div
          className="fixed inset-0 z-30 bg-black/40 lg:hidden"
          onClick={() => setShowSidebar(false)}
          aria-hidden="true"
        />
      )}

      {/* Left history sidebar */}
      <aside
        className={`fixed lg:static inset-y-0 left-0 z-40 w-64 flex-shrink-0 border-r border-border bg-sidebar flex flex-col transition-transform duration-200 ease-unslop lg:translate-x-0 ${
          showSidebar ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex items-center justify-between gap-2 border-b border-border px-3.5 py-3">
          <span className="text-xs font-medium text-secondary-text">Threads</span>
          <div className="flex items-center gap-1">
            <Button variant="outline" size="sm" onClick={startNewThread} className="h-7 px-2.5 text-xs">
              <Plus className="h-3.5 w-3.5" strokeWidth={1.5} />
              New
            </Button>
            <button
              type="button"
              onClick={() => setShowSidebar(false)}
              className="lg:hidden p-1 rounded text-muted-foreground hover:text-foreground"
              aria-label="Close threads"
            >
              <X className="h-4 w-4" strokeWidth={1.5} />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-2 space-y-0.5 scrollbar-thin">
          {conversations.length === 0 ? (
            <p className="px-2.5 py-6 text-center text-xs text-muted-foreground">
              No saved conversations
            </p>
          ) : (
            conversations.map((conv) => {
              const active = conv.id === conversationId
              return (
                <button
                  key={conv.id}
                  type="button"
                  onClick={() => selectConversation(conv.id)}
                  className={`w-full rounded-lg px-2.5 py-2 text-left transition-colors duration-150 ease-unslop ${
                    active
                      ? 'bg-card text-foreground border border-border shadow-[0_1px_2px_rgba(0,0,0,0.04)]'
                      : 'text-secondary-text border border-transparent hover:bg-raised/70 hover:text-foreground'
                  }`}
                >
                  <p className="truncate text-xs font-medium">
                    {conv.title || 'Untitled thread'}
                  </p>
                  <p className="mt-0.5 text-[11px] text-muted-foreground">
                    {formatRelativeTime(conv.updated_at || conv.created_at)}
                  </p>
                </button>
              )
            })
          )}
        </div>
      </aside>

      {/* Main conversation pane */}
      <div className="flex-1 flex flex-col min-w-0 bg-card">
        {/* Conversation top bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 sm:px-5 py-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setShowSidebar(true)}
              className="lg:hidden h-8 w-8"
              aria-label="Show conversation threads"
            >
              <PanelLeft className="h-4 w-4" strokeWidth={1.5} />
            </Button>
            <div className="min-w-0">
              <h1 className="truncate text-sm font-medium text-foreground">
                {activeConversation?.title || 'Document Q&A'}
              </h1>
              <p className="text-[11px] text-muted-foreground">
                {activeDoc
                  ? `Scoped to ${activeDoc.file_name}`
                  : 'Searching across all indexed documents'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Select
              value={documentId || ''}
              onChange={(e) => setDocumentId(e.target.value || null)}
              aria-label="Filter chat by document"
              className="h-8 w-44 sm:w-56 text-xs"
            >
              <option value="">All documents</option>
              {readyDocuments.map((doc) => (
                <option key={doc.id} value={doc.id}>
                  {doc.file_name}
                </option>
              ))}
            </Select>

            {conversationId && (
              <Button variant="ghost" size="sm" onClick={startNewThread}>
                New chat
              </Button>
            )}
          </div>
        </div>

        {/* Message feed */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-5 space-y-5 scrollbar-thin">
          {historyLoading ? (
            <div className="flex items-center justify-center py-16 gap-2 text-xs text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.5} />
              <span>Loading thread</span>
            </div>
          ) : messages.length === 0 ? (
            <div className="max-w-xl mx-auto py-10 space-y-6">
              <div className="space-y-1.5">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-border bg-background text-accent-ink mb-3">
                  <MessageSquare className="h-5 w-5" strokeWidth={1.5} />
                </div>
                <h2 className="text-lg font-medium text-foreground">
                  Ask anything across your PDFs
                </h2>
                <p className="text-sm text-secondary-text">
                  Responses cite exact filenames, page ranges, and passage scores
                </p>
              </div>

              <div className="grid gap-2">
                {starterPrompts.map((promptText) => (
                  <button
                    key={promptText}
                    type="button"
                    onClick={() => sendMessage(promptText)}
                    className="flex items-center justify-between gap-3 rounded-lg border border-border bg-background px-4 py-3 text-left text-sm text-foreground hover:bg-raised/70 transition-colors duration-150 ease-unslop"
                  >
                    <span>{promptText}</span>
                    <FileText
                      className="h-4 w-4 flex-shrink-0 text-muted-foreground"
                      strokeWidth={1.5}
                    />
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((msg, idx) => {
              const citations = msg.citations || []
              const isExpanded = Boolean(expandedCitations[idx])
              const isStreamingThis =
                loading && idx === messages.length - 1 && msg.role === 'assistant'

              if (msg.role === 'user') {
                return (
                  <div key={idx} className="flex justify-end">
                    <div className="max-w-[85%] sm:max-w-[75%] rounded-xl border border-border bg-raised px-4 py-3 text-sm leading-6 text-foreground">
                      <p className="whitespace-pre-wrap break-words">{msg.content}</p>
                    </div>
                  </div>
                )
              }

              return (
                <div key={idx} className="flex justify-start">
                  <div className="w-full max-w-3xl rounded-xl border border-border bg-background px-5 py-4 space-y-3">
                    {msg.content ? (
                      <MarkdownRenderer content={msg.content} />
                    ) : (
                      isStreamingThis && (
                        <div className="flex items-center gap-2 text-xs text-muted-foreground">
                          <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={1.5} />
                          <span>Drafting response</span>
                        </div>
                      )
                    )}

                    {citations.length > 0 && (
                      <div className="border-t border-border pt-3">
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedCitations((prev) => ({
                              ...prev,
                              [idx]: !prev[idx],
                            }))
                          }
                          className="inline-flex items-center gap-1.5 text-xs font-medium text-secondary-text hover:text-foreground transition-colors"
                        >
                          <span>
                            Sources ({citations.length})
                          </span>
                          {isExpanded ? (
                            <ChevronUp className="h-3.5 w-3.5" strokeWidth={1.5} />
                          ) : (
                            <ChevronDown className="h-3.5 w-3.5" strokeWidth={1.5} />
                          )}
                        </button>

                        {!isExpanded ? (
                          <div className="mt-2 flex flex-wrap gap-1.5">
                            {citations.map((c, i) => (
                              <CitationTag key={`${c.id}-${i}`}>
                                {c.file_name} · {formatPageRange(c.page_start, c.page_end)}
                              </CitationTag>
                            ))}
                          </div>
                        ) : (
                          <div className="mt-2.5 space-y-2">
                            {citations.map((c, i) => (
                              <div
                                key={`${c.id}-${i}`}
                                className="rounded-lg border border-border border-l-2 border-l-primary bg-card p-3 space-y-1.5"
                              >
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <div className="flex items-center gap-2 min-w-0">
                                    <span className="truncate text-xs font-medium text-foreground">
                                      {c.file_name}
                                    </span>
                                    <CitationTag>
                                      {formatPageRange(c.page_start, c.page_end)}
                                      {c.chunk_index != null ? ` · #${c.chunk_index}` : ''}
                                    </CitationTag>
                                  </div>
                                  <span className="font-mono text-[11px] text-accent-ink tabular-figures">
                                    {formatScorePercent(c.score)}
                                  </span>
                                </div>
                                {c.snippet && (
                                  <p className="text-xs leading-5 text-secondary-text line-clamp-3">
                                    {c.snippet}
                                  </p>
                                )}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              )
            })
          )}

          {loading && messages[messages.length - 1]?.role === 'user' && (
            <div className="flex justify-start">
              <div className="rounded-xl border border-border bg-background px-4 py-3 flex items-center gap-2 text-xs text-muted-foreground">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-accent-ink" strokeWidth={1.5} />
                <span>Retrieving passages</span>
              </div>
            </div>
          )}

          {error && (
            <div className="flex items-center justify-between gap-3 rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-xs text-destructive">
              <div className="flex items-center gap-2">
                <AlertCircle className="h-4 w-4 flex-shrink-0" strokeWidth={1.5} />
                <span>{error}</span>
              </div>
              <button
                type="button"
                onClick={() => setError(null)}
                className="text-destructive/80 hover:text-destructive"
                aria-label="Dismiss error"
              >
                <X className="h-4 w-4" strokeWidth={1.5} />
              </button>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        {/* Input Bar */}
        <div className="border-t border-border bg-card p-3 sm:p-4">
          <form
            onSubmit={(e) => {
              e.preventDefault()
              sendMessage()
            }}
            className="max-w-3xl mx-auto"
          >
            <div className="rounded-xl border border-input bg-background p-2 focus-within:border-ring focus-within:ring-2 focus-within:ring-ring/20 transition-[border-color,box-shadow] duration-150">
              <textarea
                rows={2}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault()
                    sendMessage()
                  }
                }}
                placeholder={
                  activeDoc
                    ? `Ask a question about ${activeDoc.file_name}`
                    : 'Ask a question across your documents'
                }
                disabled={loading}
                className="w-full resize-none bg-transparent px-2 py-1 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none disabled:opacity-50"
              />

              <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-border/60">
                <div className="flex items-center gap-2">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".pdf"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0]
                      if (file) handleAttachPdf(file)
                    }}
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={uploadingFile || loading}
                    className="h-7 px-2 text-xs"
                  >
                    {uploadingFile ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={1.5} />
                    ) : (
                      <Paperclip className="h-3.5 w-3.5" strokeWidth={1.5} />
                    )}
                    <span>{uploadingFile ? 'Indexing PDF' : 'Attach PDF'}</span>
                  </Button>
                  {activeDoc && (
                    <span className="hidden sm:inline-flex items-center gap-1 rounded bg-raised px-2 py-0.5 text-[11px] text-secondary-text">
                      <span className="max-w-[140px] truncate">{activeDoc.file_name}</span>
                      <button
                        type="button"
                        onClick={() => setDocumentId(null)}
                        className="hover:text-foreground"
                        aria-label="Clear document filter"
                      >
                        <X className="h-3 w-3" strokeWidth={1.5} />
                      </button>
                    </span>
                  )}
                </div>

                <Button
                  type="submit"
                  size="sm"
                  disabled={loading || !query.trim()}
                  className="h-8 px-3"
                >
                  <Send className="h-3.5 w-3.5" strokeWidth={1.5} />
                  <span>{loading ? 'Sending' : 'Send'}</span>
                </Button>
              </div>
            </div>
          </form>
        </div>
      </div>
    </div>
  )
}
