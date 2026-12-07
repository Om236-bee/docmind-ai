import { useState, useEffect, useCallback, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import toast from 'react-hot-toast'
import {
  Upload,
  FileText,
  X,
  MessageSquare,
  Trash2,
  ChevronLeft,
  ChevronRight,
  AlertCircle,
} from 'lucide-react'
import { documentApi, dashboardApi } from '../services/api'
import type {
  Document,
  DocumentListResponse,
  DocumentUploadResponse,
  DashboardStats,
  DocumentStatus,
} from '../types'
import { formatFileSize, formatDateTime } from '../utils/format'
import { PageHeader } from '../components/ui/PageHeader'
import { Card, CardContent } from '../components/ui/Card'
import { Button } from '../components/ui/Button'
import { StatusBadge } from '../components/ui/Badge'
import { EmptyState } from '../components/ui/StatePanels'

const filterTabs: { label: string; value: string }[] = [
  { label: 'All', value: '' },
  { label: 'Ready', value: 'ready' },
  { label: 'Processing', value: 'processing' },
  { label: 'Failed', value: 'failed' },
]

export function Documents() {
  const navigate = useNavigate()
  const [documents, setDocuments] = useState<Document[]>([])
  const [stats, setStats] = useState<DashboardStats | null>(null)
  const [loading, setLoading] = useState(true)
  const [uploading, setUploading] = useState(false)
  const [uploadProgress, setUploadProgress] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const [page, setPage] = useState(1)
  const [totalPages, setTotalPages] = useState(1)
  const [statusFilter, setStatusFilter] = useState<string>('')
  const [showUploadModal, setShowUploadModal] = useState(false)
  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [isDragging, setIsDragging] = useState(false)
  const pollingRef = useRef<Record<string, ReturnType<typeof setInterval>>>({})
  const fileInputRef = useRef<HTMLInputElement>(null)

  const fetchDocuments = useCallback(async () => {
    setLoading(true)
    try {
      const response: DocumentListResponse = await documentApi.list({
        page,
        page_size: 20,
        status_filter: statusFilter || undefined,
      })
      setDocuments(response.documents)
      setTotalPages(Math.max(1, Math.ceil(response.total / response.page_size)))
    } catch (err: any) {
      setError(err.response?.data?.detail || 'Failed to load documents')
    } finally {
      setLoading(false)
    }
  }, [page, statusFilter])

  const fetchStats = useCallback(async () => {
    try {
      const response: DashboardStats = await dashboardApi.getStats()
      setStats(response)
    } catch (err) {
      console.error('Failed to fetch stats:', err)
    }
  }, [])

  useEffect(() => {
    fetchDocuments()
    fetchStats()
  }, [fetchDocuments, fetchStats])

  const startPolling = useCallback(
    (documentId: string) => {
      if (pollingRef.current[documentId]) return

      const interval = setInterval(async () => {
        try {
          const status = await documentApi.getStatus(documentId)
          setDocuments((prev) =>
            prev.map((doc) => {
              if (doc.id !== documentId) return doc
              if (status.status === 'ready' || status.status === 'failed') {
                clearInterval(pollingRef.current[documentId])
                delete pollingRef.current[documentId]
                fetchStats()
              }
              return {
                ...doc,
                status: status.status as DocumentStatus,
                pages: status.pages ?? doc.pages,
                chunks: status.chunks ?? doc.chunks,
                error: status.error ?? doc.error,
              }
            })
          )
        } catch (err) {
          console.error('Polling error:', err)
        }
      }, 3000)

      pollingRef.current[documentId] = interval
    },
    [fetchStats]
  )

  useEffect(() => {
    documents.forEach((doc) => {
      if (doc.status === 'processing' || doc.status === 'uploaded') {
        startPolling(doc.id)
      }
    })
  }, [documents, startPolling])

  useEffect(() => {
    return () => {
      Object.values(pollingRef.current).forEach(clearInterval)
    }
  }, [])

  const validateAndSelectFile = (file: File) => {
    if (file.type !== 'application/pdf') {
      setError('Only PDF files are supported')
      return
    }
    if (file.size > 25 * 1024 * 1024) {
      setError('File size must be under 25 MB')
      return
    }
    setSelectedFile(file)
    setError(null)
  }

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (file) validateAndSelectFile(file)
  }

  const handleUpload = async () => {
    if (!selectedFile) return

    setUploading(true)
    setUploadProgress(0)
    setError(null)

    const progressInterval = setInterval(() => {
      setUploadProgress((prev) => Math.min(prev + 10, 90))
    }, 200)

    try {
      const response: DocumentUploadResponse = await documentApi.upload(selectedFile)
      clearInterval(progressInterval)
      setUploadProgress(100)

      setDocuments((prev) => [
        {
          id: response.id,
          file_name: response.file_name,
          file_size: response.file_size,
          pages: 0,
          chunks: 0,
          status: response.status,
          error: null,
          created_at: new Date().toISOString(),
        },
        ...prev,
      ])

      startPolling(response.id)
      toast.success(`${response.file_name} uploaded`)
      setShowUploadModal(false)
      setSelectedFile(null)
      setUploadProgress(0)
      fetchStats()
    } catch (err: any) {
      clearInterval(progressInterval)
      setUploadProgress(0)
      setError(err.response?.data?.detail || 'Upload failed')
    } finally {
      setUploading(false)
    }
  }

  const handleDelete = async (documentId: string) => {
    if (!window.confirm('Delete this document and its indexed chunks?')) return

    try {
      await documentApi.delete(documentId)
      setDocuments((prev) => prev.filter((doc) => doc.id !== documentId))
      toast.success('Document deleted')
      fetchStats()
    } catch (err: any) {
      setError(err.response?.data?.detail || 'Failed to delete document')
    }
  }

  return (
    <div className="space-y-6 animate-fade-enter">
      <PageHeader
        title="Documents"
        description="Upload PDFs, track indexing progress, and open files in chat"
        actions={
          <Button onClick={() => setShowUploadModal(true)} disabled={uploading}>
            <Upload className="h-4 w-4" strokeWidth={1.5} />
            Upload document
          </Button>
        }
      />

      {/* Summary figures + Status filter tabs */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="inline-flex items-center rounded-lg border border-border bg-card p-1 self-start">
          {filterTabs.map((tab) => {
            const active = statusFilter === tab.value
            const count =
              tab.value === ''
                ? stats?.total_documents
                : tab.value === 'ready'
                ? stats?.ready_documents
                : tab.value === 'processing'
                ? stats?.processing_documents
                : stats?.failed_documents
            return (
              <button
                key={tab.label}
                type="button"
                onClick={() => {
                  setStatusFilter(tab.value)
                  setPage(1)
                }}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors duration-150 ease-unslop ${
                  active
                    ? 'bg-raised text-foreground'
                    : 'text-secondary-text hover:text-foreground'
                }`}
              >
                <span>{tab.label}</span>
                {typeof count === 'number' && (
                  <span className="font-mono text-[11px] text-muted-foreground tabular-figures">
                    {count}
                  </span>
                )}
              </button>
            )
          })}
        </div>

        {stats && (
          <div className="flex items-center gap-4 font-mono text-xs text-muted-foreground tabular-figures">
            <span>{stats.total_pages.toLocaleString()} pages</span>
            <span>{stats.total_chunks.toLocaleString()} chunks</span>
          </div>
        )}
      </div>

      {/* Error banner */}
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

      {/* Document Table */}
      <Card className="overflow-hidden">
        {loading ? (
          <CardContent className="p-6 space-y-3">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-12 rounded-lg bg-raised" />
            ))}
          </CardContent>
        ) : documents.length === 0 ? (
          <EmptyState
            icon={FileText}
            title={statusFilter ? `No ${statusFilter} documents` : 'No documents yet'}
            description={
              statusFilter
                ? 'Switch filters or upload a new PDF document'
                : 'Upload your first PDF to extract pages and index it for search and chat'
            }
            action={
              !statusFilter ? (
                <Button onClick={() => setShowUploadModal(true)}>
                  <Upload className="h-4 w-4" strokeWidth={1.5} />
                  Upload document
                </Button>
              ) : undefined
            }
          />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="border-b border-border bg-raised/60">
                    <th className="px-5 py-3 text-xs font-medium text-muted-foreground">
                      Document
                    </th>
                    <th className="hidden md:table-cell px-4 py-3 text-xs font-medium text-muted-foreground text-right">
                      Size
                    </th>
                    <th className="hidden lg:table-cell px-4 py-3 text-xs font-medium text-muted-foreground text-right">
                      Pages
                    </th>
                    <th className="hidden lg:table-cell px-4 py-3 text-xs font-medium text-muted-foreground text-right">
                      Chunks
                    </th>
                    <th className="px-4 py-3 text-xs font-medium text-muted-foreground">
                      Status
                    </th>
                    <th className="hidden md:table-cell px-4 py-3 text-xs font-medium text-muted-foreground">
                      Uploaded
                    </th>
                    <th className="px-5 py-3 text-xs font-medium text-muted-foreground text-right">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {documents.map((doc) => (
                    <tr
                      key={doc.id}
                      className="hover:bg-raised/40 transition-colors duration-150 ease-unslop"
                    >
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-lg border border-border bg-background text-muted-foreground">
                            <FileText className="h-4 w-4" strokeWidth={1.5} />
                          </div>
                          <div className="min-w-0">
                            <p className="truncate max-w-[260px] sm:max-w-xs text-sm font-medium text-foreground">
                              {doc.file_name}
                            </p>
                            <p className="md:hidden font-mono text-[11px] text-muted-foreground tabular-figures">
                              {formatFileSize(doc.file_size)} · {doc.pages} pp
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="hidden md:table-cell px-4 py-3.5 text-right font-mono text-xs text-secondary-text tabular-figures">
                        {formatFileSize(doc.file_size)}
                      </td>
                      <td className="hidden lg:table-cell px-4 py-3.5 text-right font-mono text-xs text-secondary-text tabular-figures">
                        {doc.pages}
                      </td>
                      <td className="hidden lg:table-cell px-4 py-3.5 text-right font-mono text-xs text-secondary-text tabular-figures">
                        {doc.chunks}
                      </td>
                      <td className="px-4 py-3.5">
                        <StatusBadge status={doc.status} />
                        {doc.error && (
                          <p
                            className="mt-1 max-w-[220px] truncate text-xs text-destructive"
                            title={doc.error}
                          >
                            {doc.error}
                          </p>
                        )}
                      </td>
                      <td className="hidden md:table-cell px-4 py-3.5 text-xs text-secondary-text tabular-figures whitespace-nowrap">
                        {formatDateTime(doc.created_at)}
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <div className="inline-flex items-center justify-end gap-1">
                          {doc.status === 'ready' && (
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => navigate(`/chat?doc=${doc.id}`)}
                            >
                              <MessageSquare className="h-3.5 w-3.5" strokeWidth={1.5} />
                              Chat
                            </Button>
                          )}
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => handleDelete(doc.id)}
                            disabled={doc.status === 'processing'}
                            className="h-8 w-8 text-muted-foreground hover:text-destructive"
                            aria-label={`Delete ${doc.file_name}`}
                          >
                            <Trash2 className="h-4 w-4" strokeWidth={1.5} />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {totalPages > 1 && (
              <div className="flex items-center justify-between border-t border-border px-5 py-3.5">
                <p className="font-mono text-xs text-muted-foreground tabular-figures">
                  Page {page} of {totalPages}
                </p>
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    disabled={page === 1}
                  >
                    <ChevronLeft className="h-4 w-4" strokeWidth={1.5} />
                    Previous
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    disabled={page === totalPages}
                  >
                    Next
                    <ChevronRight className="h-4 w-4" strokeWidth={1.5} />
                  </Button>
                </div>
              </div>
            )}
          </>
        )}
      </Card>

      {/* Upload Modal */}
      {showUploadModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-black/50"
            onClick={() => {
              if (!uploading) {
                setShowUploadModal(false)
                setSelectedFile(null)
                setError(null)
              }
            }}
            aria-hidden="true"
          />
          <Card className="relative z-10 w-full max-w-md shadow-[0_16px_48px_rgba(0,0,0,0.2)] animate-fade-enter">
            <div className="flex items-center justify-between border-b border-border px-5 py-4">
              <div>
                <h2 className="text-base font-medium text-foreground">Upload document</h2>
                <p className="text-xs text-muted-foreground">PDF files up to 25 MB</p>
              </div>
              <button
                type="button"
                disabled={uploading}
                onClick={() => {
                  setShowUploadModal(false)
                  setSelectedFile(null)
                  setError(null)
                }}
                className="rounded-md p-1.5 text-muted-foreground hover:bg-raised hover:text-foreground transition-colors"
                aria-label="Close upload dialog"
              >
                <X className="h-4 w-4" strokeWidth={1.5} />
              </button>
            </div>

            <div className="p-5 space-y-4">
              {error && (
                <div className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2.5 text-xs text-destructive">
                  {error}
                </div>
              )}

              {!selectedFile ? (
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => fileInputRef.current?.click()}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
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
                    if (file) validateAndSelectFile(file)
                  }}
                  className={`rounded-xl border border-dashed p-8 text-center cursor-pointer transition-colors duration-150 ease-unslop ${
                    isDragging
                      ? 'border-primary bg-primary/5'
                      : 'border-input bg-background hover:border-foreground/30 hover:bg-raised/40'
                  }`}
                >
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".pdf"
                    onChange={handleFileSelect}
                    className="hidden"
                  />
                  <div className="mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-lg border border-border bg-card text-muted-foreground">
                    <Upload className="h-5 w-5" strokeWidth={1.5} />
                  </div>
                  <p className="text-sm font-medium text-foreground">
                    Drop a PDF here or click to browse
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Maximum size 25 MB
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="flex items-center gap-3 rounded-lg border border-border bg-background p-3.5">
                    <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-lg border border-border bg-card text-accent-ink">
                      <FileText className="h-5 w-5" strokeWidth={1.5} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-foreground">
                        {selectedFile.name}
                      </p>
                      <p className="font-mono text-xs text-muted-foreground tabular-figures">
                        {formatFileSize(selectedFile.size)}
                      </p>
                    </div>
                    {!uploading && (
                      <button
                        type="button"
                        onClick={() => setSelectedFile(null)}
                        className="rounded-md p-1 text-muted-foreground hover:bg-raised hover:text-foreground"
                        aria-label="Remove selected file"
                      >
                        <X className="h-4 w-4" strokeWidth={1.5} />
                      </button>
                    )}
                  </div>

                  {uploading ? (
                    <div className="space-y-2">
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-raised">
                        <div
                          className="h-full bg-primary transition-[width] duration-200 ease-unslop"
                          style={{ width: `${uploadProgress}%` }}
                        />
                      </div>
                      <p className="text-center font-mono text-xs text-secondary-text tabular-figures">
                        Uploading {uploadProgress}%
                      </p>
                    </div>
                  ) : (
                    <Button onClick={handleUpload} className="w-full h-10">
                      Upload document
                    </Button>
                  )}
                </div>
              )}
            </div>
          </Card>
        </div>
      )}
    </div>
  )
}
