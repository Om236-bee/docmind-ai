import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import {
  Upload,
  MessageSquare,
  Search,
  BookOpenText,
  GitCompare,
  Braces,
  ArrowRight,
  ChevronRight,
  FileText,
  Loader2,
} from 'lucide-react'
import { api, chatApi, documentApi } from '../services/api'
import type { DashboardStats } from '../types'
import { useAuthStore } from '../store/authStore'
import { formatRelativeTime } from '../utils/format'
import { DocumentList } from '../components/DocumentList'
import { PageHeader } from '../components/ui/PageHeader'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '../components/ui/Card'
import { Button } from '../components/ui/Button'
import { Skeleton } from '../components/ui/Skeleton'
import { ErrorState, EmptyState } from '../components/ui/StatePanels'

interface ConversationSummary {
  id: string
  title: string
  created_at: string
  updated_at?: string
}

const quickActions = [
  {
    label: 'Ask cited questions',
    description: 'Query across your PDFs with page citations',
    href: '/chat',
    icon: MessageSquare,
  },
  {
    label: 'Hybrid passage search',
    description: 'Combine semantic vector and keyword matches',
    href: '/search',
    icon: Search,
  },
  {
    label: 'Summarize document',
    description: 'Generate structured briefs from long PDFs',
    href: '/summarize',
    icon: BookOpenText,
  },
  {
    label: 'Compare two documents',
    description: 'Surface differences and shared clauses',
    href: '/compare',
    icon: GitCompare,
  },
  {
    label: 'Extract structured fields',
    description: 'Pull JSON schemas from tables and forms',
    href: '/extract',
    icon: Braces,
  },
]

export default function Dashboard() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { user } = useAuthStore()
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [isDragging, setIsDragging] = useState(false)
  const [uploading, setUploading] = useState(false)

  const {
    data: stats,
    isLoading,
    error,
    refetch,
  } = useQuery({
    queryKey: ['dashboardStats'],
    queryFn: async () => {
      const response = await api.get<DashboardStats>('/dashboard/stats')
      return response.data
    },
  })

  const { data: conversations = [], isLoading: conversationsLoading } = useQuery({
    queryKey: ['conversations'],
    queryFn: async () => {
      const data = await chatApi.listConversations()
      return (Array.isArray(data) ? data : []) as ConversationSummary[]
    },
  })

  useEffect(() => {
    const interval = setInterval(() => {
      refetch()
    }, 30000)
    return () => clearInterval(interval)
  }, [refetch])

  const handleUploadFile = async (file: File) => {
    if (file.type !== 'application/pdf') {
      toast.error('Only PDF files are supported')
      return
    }
    if (file.size > 25 * 1024 * 1024) {
      toast.error('File size must be under 25 MB')
      return
    }

    setUploading(true)
    try {
      await documentApi.upload(file)
      toast.success(`${file.name} uploaded for indexing`)
      queryClient.invalidateQueries({ queryKey: ['documents'] })
      queryClient.invalidateQueries({ queryKey: ['dashboardStats'] })
    } catch (err: any) {
      toast.error(err.response?.data?.detail || 'Upload failed')
    } finally {
      setUploading(false)
      if (fileInputRef.current) {
        fileInputRef.current.value = ''
      }
    }
  }

  if (isLoading) {
    return (
      <div className="space-y-6">
        <div className="space-y-2 pb-6 border-b border-border">
          <Skeleton className="h-7 w-56" />
          <Skeleton className="h-4 w-80" />
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <Card key={i}>
              <CardContent className="p-5 space-y-3">
                <Skeleton className="h-3.5 w-24" />
                <Skeleton className="h-8 w-16" />
                <Skeleton className="h-3 w-28" />
              </CardContent>
            </Card>
          ))}
        </div>
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="lg:col-span-2 space-y-6">
            <Skeleton className="h-28 w-full rounded-xl" />
            <Skeleton className="h-72 w-full rounded-xl" />
          </div>
          <div className="space-y-6">
            <Skeleton className="h-44 w-full rounded-xl" />
            <Skeleton className="h-64 w-full rounded-xl" />
          </div>
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <ErrorState
        title="Unable to load dashboard"
        description="Could not fetch workspace metrics. Verify the backend is running and retry"
        onRetry={() => refetch()}
      />
    )
  }

  const totalDocs = stats?.total_documents || 0
  const readyDocs = stats?.ready_documents || 0
  const processingDocs = stats?.processing_documents || 0
  const failedDocs = stats?.failed_documents || 0

  const readyPct = totalDocs > 0 ? (readyDocs / totalDocs) * 100 : 0
  const processingPct = totalDocs > 0 ? (processingDocs / totalDocs) * 100 : 0
  const failedPct = totalDocs > 0 ? (failedDocs / totalDocs) * 100 : 0
  const queuedDocs = Math.max(0, totalDocs - readyDocs - processingDocs - failedDocs)
  const queuedPct = totalDocs > 0 ? (queuedDocs / totalDocs) * 100 : 0

  const accountHandle = user?.email ? user.email.split('@')[0] : 'Workspace'

  return (
    <div className="space-y-6 animate-fade-enter">
      <PageHeader
        title={`${accountHandle}'s workspace`}
        description="Corpus status, recent PDFs, and active analysis threads"
        actions={
          <>
            <Button variant="outline" onClick={() => navigate('/chat')}>
              <MessageSquare className="h-4 w-4" strokeWidth={1.5} />
              New chat
            </Button>
            <Button onClick={() => navigate('/documents')}>
              <Upload className="h-4 w-4" strokeWidth={1.5} />
              Upload PDF
            </Button>
          </>
        }
      />

      {/* 4 compact KPI numbers */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <MetricCard
          label="Documents"
          value={totalDocs}
          sublabel={`${readyDocs} indexed and ready`}
        />
        <MetricCard
          label="Indexed pages"
          value={stats?.total_pages || 0}
          sublabel="Extracted PDF pages"
        />
        <MetricCard
          label="Searchable chunks"
          value={stats?.total_chunks || 0}
          sublabel="Vector + BM25 segments"
        />
        <MetricCard
          label="Conversations"
          value={stats?.total_conversations || 0}
          sublabel="Saved Q&A threads"
        />
      </div>

      {/* Main asymmetric grid */}
      <div className="grid gap-6 lg:grid-cols-3">
        {/* Left 2/3: Corpus status breakdown + Recent documents */}
        <div className="lg:col-span-2 space-y-6">
          {/* Activity & Indexing Overview */}
          <Card>
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <CardTitle>Corpus indexing health</CardTitle>
                  <CardDescription className="mt-0.5">
                    Processing breakdown across {totalDocs} uploaded{' '}
                    {totalDocs === 1 ? 'document' : 'documents'}
                  </CardDescription>
                </div>
                <span className="font-mono text-xs text-accent-ink tabular-figures">
                  {totalDocs > 0 ? `${Math.round(readyPct)}% ready` : 'No files'}
                </span>
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-raised flex">
                {readyPct > 0 && (
                  <div
                    className="h-full bg-positive transition-[width] duration-300 ease-unslop"
                    style={{ width: `${readyPct}%` }}
                  />
                )}
                {processingPct > 0 && (
                  <div
                    className="h-full bg-warning transition-[width] duration-300 ease-unslop"
                    style={{ width: `${processingPct}%` }}
                  />
                )}
                {queuedPct > 0 && (
                  <div
                    className="h-full bg-muted-foreground/40 transition-[width] duration-300 ease-unslop"
                    style={{ width: `${queuedPct}%` }}
                  />
                )}
                {failedPct > 0 && (
                  <div
                    className="h-full bg-destructive transition-[width] duration-300 ease-unslop"
                    style={{ width: `${failedPct}%` }}
                  />
                )}
              </div>

              <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-secondary-text tabular-figures">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-positive" />
                  Ready <span className="font-mono text-foreground">{readyDocs}</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-warning" />
                  Processing <span className="font-mono text-foreground">{processingDocs}</span>
                </span>
                {queuedDocs > 0 && (
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-muted-foreground/50" />
                    Queued <span className="font-mono text-foreground">{queuedDocs}</span>
                  </span>
                )}
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-destructive" />
                  Failed <span className="font-mono text-foreground">{failedDocs}</span>
                </span>
              </div>
            </CardContent>
          </Card>

          {/* Recent documents */}
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0">
              <div>
                <CardTitle>Recent documents</CardTitle>
                <CardDescription className="mt-0.5">
                  Latest PDFs in your library
                </CardDescription>
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => navigate('/documents')}
              >
                View all
                <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.5} />
              </Button>
            </CardHeader>
            <CardContent>
              <DocumentList onRefresh={refetch} limit={5} hideSearch />
            </CardContent>
          </Card>
        </div>

        {/* Right 1/3: Quick upload, Quick actions, Recent conversations */}
        <div className="space-y-6">
          {/* Quick upload dropzone */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle>Upload document</CardTitle>
              <CardDescription>PDF files up to 25 MB</CardDescription>
            </CardHeader>
            <CardContent>
              <div
                role="button"
                tabIndex={0}
                onClick={() => !uploading && fileInputRef.current?.click()}
                onKeyDown={(e) => {
                  if ((e.key === 'Enter' || e.key === ' ') && !uploading) {
                    e.preventDefault()
                    fileInputRef.current?.click()
                  }
                }}
                onDragOver={(e) => {
                  e.preventDefault()
                  setIsDragging(true)
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={(e) => {
                  e.preventDefault()
                  setIsDragging(false)
                  const file = e.dataTransfer.files?.[0]
                  if (file) handleUploadFile(file)
                }}
                className={`rounded-lg border border-dashed p-5 text-center cursor-pointer transition-colors duration-150 ease-unslop ${
                  isDragging
                    ? 'border-primary bg-primary/5'
                    : 'border-input bg-background hover:border-foreground/30 hover:bg-raised/40'
                }`}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".pdf"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0]
                    if (file) handleUploadFile(file)
                  }}
                />
                {uploading ? (
                  <div className="flex flex-col items-center gap-2 py-2">
                    <Loader2 className="h-5 w-5 animate-spin text-accent-ink" strokeWidth={1.5} />
                    <p className="text-xs font-medium text-foreground">Uploading PDF</p>
                  </div>
                ) : (
                  <div className="flex flex-col items-center gap-1.5">
                    <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-card text-muted-foreground mb-1">
                      <Upload className="h-4 w-4" strokeWidth={1.5} />
                    </div>
                    <p className="text-xs font-medium text-foreground">
                      Drop a PDF here or browse
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      Indexed automatically for chat and search
                    </p>
                  </div>
                )}
              </div>
            </CardContent>
          </Card>

          {/* Quick actions */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle>Analysis tools</CardTitle>
            </CardHeader>
            <CardContent className="p-2 pt-0">
              <div className="divide-y divide-border">
                {quickActions.map((action) => (
                  <button
                    key={action.href}
                    type="button"
                    onClick={() => navigate(action.href)}
                    className="w-full flex items-center gap-3 px-3 py-2.5 text-left rounded-lg hover:bg-raised/70 transition-colors duration-150 ease-unslop group"
                  >
                    <action.icon
                      className="h-4 w-4 flex-shrink-0 text-muted-foreground group-hover:text-accent-ink transition-colors"
                      strokeWidth={1.5}
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-foreground">{action.label}</p>
                      <p className="truncate text-xs text-muted-foreground">
                        {action.description}
                      </p>
                    </div>
                    <ChevronRight
                      className="h-4 w-4 text-muted-foreground flex-shrink-0"
                      strokeWidth={1.5}
                    />
                  </button>
                ))}
              </div>
            </CardContent>
          </Card>

          {/* Recent conversations */}
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
              <CardTitle>Recent conversations</CardTitle>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => navigate('/history')}
              >
                History
                <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.5} />
              </Button>
            </CardHeader>
            <CardContent>
              {conversationsLoading ? (
                <div className="space-y-2.5">
                  {[1, 2, 3].map((i) => (
                    <Skeleton key={i} className="h-12 w-full rounded-lg" />
                  ))}
                </div>
              ) : conversations.length === 0 ? (
                <EmptyState
                  icon={FileText}
                  title="No conversations yet"
                  description="Start a chat to ask questions across your documents"
                  className="py-6 px-2"
                />
              ) : (
                <div className="divide-y divide-border rounded-lg border border-border overflow-hidden">
                  {conversations.slice(0, 4).map((conv) => (
                    <button
                      key={conv.id}
                      type="button"
                      onClick={() => navigate(`/chat?conversation=${conv.id}`)}
                      className="w-full px-3.5 py-2.5 text-left bg-card hover:bg-raised/60 transition-colors duration-150 ease-unslop"
                    >
                      <p className="truncate text-sm font-medium text-foreground">
                        {conv.title || 'Untitled thread'}
                      </p>
                      <p className="mt-0.5 text-[11px] text-muted-foreground">
                        {formatRelativeTime(conv.updated_at || conv.created_at)}
                      </p>
                    </button>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  )
}

function MetricCard({
  label,
  value,
  sublabel,
}: {
  label: string
  value: number
  sublabel: string
}) {
  return (
    <Card>
      <CardContent className="p-5">
        <p className="text-xs font-medium text-muted-foreground">{label}</p>
        <p className="mt-2 text-[28px] font-medium leading-none text-foreground tabular-figures">
          {value.toLocaleString()}
        </p>
        <p className="mt-2 text-xs text-secondary-text">{sublabel}</p>
      </CardContent>
    </Card>
  )
}
