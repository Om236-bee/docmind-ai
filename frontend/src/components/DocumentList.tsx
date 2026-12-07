import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { api } from '../services/api'
import type { Document } from '../types'
import { formatFileSize, formatRelativeTime } from '../utils/format'
import {
  FileText,
  Trash2,
  RefreshCw,
  MessageSquare,
  MoreVertical,
  Search as SearchIcon,
} from 'lucide-react'
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from './ui/DropdownMenu'
import { Button } from './ui/Button'
import { Input } from './ui/Input'
import { Skeleton } from './ui/Skeleton'
import { StatusBadge } from './ui/Badge'
import { EmptyState, ErrorState } from './ui/StatePanels'
import toast from 'react-hot-toast'

interface DocumentListProps {
  onRefresh?: () => void
  selectable?: boolean
  selectedIds?: string[]
  onSelectionChange?: (ids: string[]) => void
  limit?: number
  hideSearch?: boolean
}

export function DocumentList({
  onRefresh,
  selectable = false,
  selectedIds = [],
  onSelectionChange,
  limit,
  hideSearch = false,
}: DocumentListProps) {
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const [searchQuery, setSearchQuery] = useState('')

  const {
    data: documents = [],
    isLoading,
    error,
    refetch,
  } = useQuery({
    queryKey: ['documents'],
    queryFn: async () => {
      const response = await api.get<{
        documents: Document[]
        total: number
        page: number
        page_size: number
      }>('/documents')

      return response.data.documents
    },
  })

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      await api.delete(`/documents/${id}`)
      return id
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['documents'] })
      queryClient.invalidateQueries({ queryKey: ['dashboardStats'] })
      toast.success('Document deleted')
      onRefresh?.()
    },
    onError: (err: any) => {
      toast.error(err.response?.data?.detail || 'Failed to delete document')
    },
  })

  const retryMutation = useMutation({
    mutationFn: async (id: string) => {
      await api.post(`/documents/${id}/retry`)
      return id
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['documents'] })
      queryClient.invalidateQueries({ queryKey: ['dashboardStats'] })
      toast.success('Processing restarted')
      onRefresh?.()
    },
    onError: (err: any) => {
      toast.error(err.response?.data?.detail || 'Failed to retry processing')
    },
  })

  const filteredDocs = documents.filter((doc) =>
    doc.file_name.toLowerCase().includes(searchQuery.toLowerCase())
  )
  const visibleDocs = limit ? filteredDocs.slice(0, limit) : filteredDocs

  if (isLoading) {
    return (
      <div className="divide-y divide-border rounded-lg border border-border">
        {[1, 2, 3, 4].map((i) => (
          <DocumentRowSkeleton key={i} selectable={selectable} />
        ))}
      </div>
    )
  }

  if (error) {
    return (
      <ErrorState
        title="Unable to load documents"
        description="Check your connection or sign in again to view your corpus"
        onRetry={() => refetch()}
      />
    )
  }

  if (!documents.length) {
    return (
      <EmptyState
        icon={FileText}
        title="No documents uploaded"
        description="Upload a PDF to index its pages and start asking questions"
        action={
          <Button size="sm" onClick={() => navigate('/documents')}>
            Go to Documents
          </Button>
        }
      />
    )
  }

  return (
    <div className="space-y-3">
      {!hideSearch && (
        <div className="relative max-w-xs">
          <SearchIcon
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground"
            strokeWidth={1.5}
          />
          <Input
            type="text"
            placeholder="Filter documents"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="h-9 pl-9"
          />
        </div>
      )}

      {!visibleDocs.length ? (
        <EmptyState
          icon={SearchIcon}
          title="No matching documents"
          description="Try a different filename or clear the filter"
        />
      ) : (
        <div className="divide-y divide-border rounded-lg border border-border overflow-hidden">
          {visibleDocs.map((doc) => (
            <DocumentRow
              key={doc.id}
              doc={doc}
              selectable={selectable}
              isSelected={selectedIds.includes(doc.id)}
              selectedIds={selectedIds}
              onSelectionChange={onSelectionChange}
              onDelete={deleteMutation.mutate}
              onRetry={retryMutation.mutate}
              onChat={(id) => navigate(`/chat?doc=${id}`)}
              isDeleting={deleteMutation.isPending && deleteMutation.variables === doc.id}
              isRetrying={retryMutation.isPending && retryMutation.variables === doc.id}
            />
          ))}
        </div>
      )}
    </div>
  )
}

function DocumentRow({
  doc,
  selectable,
  isSelected,
  selectedIds,
  onSelectionChange,
  onDelete,
  onRetry,
  onChat,
  isDeleting,
  isRetrying,
}: {
  doc: Document
  selectable: boolean
  isSelected: boolean
  selectedIds: string[]
  onSelectionChange?: (ids: string[]) => void
  onDelete: (id: string) => void
  onRetry: (id: string) => void
  onChat: (id: string) => void
  isDeleting: boolean
  isRetrying: boolean
}) {
  const handleCheckboxChange = (checked: boolean) => {
    if (!onSelectionChange) return
    if (checked) {
      onSelectionChange([...selectedIds, doc.id])
    } else {
      onSelectionChange(selectedIds.filter((id) => id !== doc.id))
    }
  }

  return (
    <div className="flex items-center gap-3 px-4 py-3 bg-card hover:bg-raised/60 transition-colors duration-150 ease-unslop">
      {selectable && (
        <input
          type="checkbox"
          checked={isSelected}
          onChange={(e) => handleCheckboxChange(e.target.checked)}
          className="h-4 w-4 rounded border-input text-primary focus:ring-ring"
        />
      )}

      <div className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-lg border border-border bg-background text-muted-foreground">
        <FileText className="h-4 w-4" strokeWidth={1.5} />
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2.5 flex-wrap">
          <span className="truncate text-sm font-medium text-foreground">
            {doc.file_name}
          </span>
          <StatusBadge status={doc.status} />
        </div>
        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 font-mono text-[11px] text-muted-foreground tabular-figures">
          <span>{doc.pages} pp</span>
          <span>{doc.chunks} chunks</span>
          <span>{formatFileSize(doc.file_size)}</span>
          <span className="font-sans">{formatRelativeTime(doc.created_at)}</span>
        </div>
        {doc.error && (
          <p className="mt-1 truncate text-xs text-destructive" title={doc.error}>
            {doc.error}
          </p>
        )}
      </div>

      <div className="flex items-center gap-1 flex-shrink-0">
        {doc.status === 'ready' && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => onChat(doc.id)}
            className="hidden sm:inline-flex text-xs"
          >
            <MessageSquare className="h-3.5 w-3.5" strokeWidth={1.5} />
            Chat
          </Button>
        )}

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" className="h-8 w-8" aria-label="Document actions">
              <MoreVertical className="h-4 w-4" strokeWidth={1.5} />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {doc.status === 'ready' && (
              <DropdownMenuItem onClick={() => onChat(doc.id)}>
                <MessageSquare className="h-4 w-4 text-muted-foreground" strokeWidth={1.5} />
                <span>Chat with document</span>
              </DropdownMenuItem>
            )}
            {doc.status === 'failed' && (
              <DropdownMenuItem
                onClick={() => onRetry(doc.id)}
                disabled={isRetrying}
              >
                <RefreshCw
                  className={`h-4 w-4 text-muted-foreground ${isRetrying ? 'animate-spin' : ''}`}
                  strokeWidth={1.5}
                />
                <span>Retry processing</span>
              </DropdownMenuItem>
            )}
            {(doc.status === 'ready' || doc.status === 'failed') && (
              <DropdownMenuSeparator />
            )}
            <DropdownMenuItem
              onClick={() => onDelete(doc.id)}
              disabled={isDeleting || doc.status === 'processing'}
              className="text-destructive focus:text-destructive"
            >
              <Trash2 className="h-4 w-4" strokeWidth={1.5} />
              <span>Delete</span>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </div>
  )
}

function DocumentRowSkeleton({ selectable }: { selectable: boolean }) {
  return (
    <div className="flex items-center gap-3 px-4 py-3 bg-card">
      {selectable && <Skeleton className="h-4 w-4 rounded" />}
      <Skeleton className="h-9 w-9 rounded-lg" />
      <div className="flex-1 space-y-2">
        <Skeleton className="h-4 w-48" />
        <Skeleton className="h-3 w-64" />
      </div>
      <Skeleton className="h-8 w-8 rounded-lg" />
    </div>
  )
}
