import { useState, useEffect, useCallback } from 'react'
import { Search as SearchIcon, AlertCircle, X, FileText } from 'lucide-react'
import { api } from '../services/api'
import type { Document } from '../types'
import { formatPageRange, formatScorePercent } from '../utils/format'
import { PageHeader } from '../components/ui/PageHeader'
import { Card, CardContent } from '../components/ui/Card'
import { Button } from '../components/ui/Button'
import { Input, Label, Select } from '../components/ui/Input'
import { CitationTag } from '../components/ui/Badge'
import { EmptyState } from '../components/ui/StatePanels'

interface SearchResult {
  id: string
  text: string
  metadata: Record<string, any>
  score: number
  vector_score: number | null
  bm25_score: number | null
}

interface SearchResponse {
  query: string
  results: SearchResult[]
  total: number
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

export function Search() {
  const [query, setQuery] = useState('')
  const [submittedQuery, setSubmittedQuery] = useState('')
  const [results, setResults] = useState<SearchResult[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [documents, setDocuments] = useState<Document[]>([])
  const [selectedDocId, setSelectedDocId] = useState<string>('')
  const [hasMore, setHasMore] = useState(false)

  const fetchDocuments = useCallback(async () => {
    try {
      const response = await api.get('/documents/', { params: { page: 1, page_size: 100 } })
      setDocuments(response.data.documents)
    } catch (err) {
      console.error('Failed to fetch documents:', err)
    }
  }, [])

  useEffect(() => {
    fetchDocuments()
  }, [fetchDocuments])

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault()
    const trimmed = query.trim()
    if (!trimmed) return

    setLoading(true)
    setError(null)
    setSubmittedQuery(trimmed)

    try {
      const filter = selectedDocId ? { document_id: selectedDocId } : {}
      const response = await api.post('/search/', { query: trimmed, k: 10, ...filter })
      const data: SearchResponse = response.data
      setResults(data.results)
      setHasMore(data.total > data.results.length)
    } catch (err: any) {
      setError(err.response?.data?.detail || 'Search failed')
    } finally {
      setLoading(false)
    }
  }

  const handleLoadMore = async () => {
    if (loading || !hasMore) return

    setLoading(true)
    try {
      const filter = selectedDocId ? { document_id: selectedDocId } : {}
      const response = await api.post('/search/', {
        query: submittedQuery || query.trim(),
        k: 10,
        ...filter,
      })
      const data: SearchResponse = response.data
      setResults((prev) => [...prev, ...data.results])
      setHasMore(results.length + data.results.length < data.total)
    } catch (err: any) {
      setError(err.response?.data?.detail || 'Failed to load more results')
    } finally {
      setLoading(false)
    }
  }

  const highlightText = (text: string, term: string) => {
    if (!term.trim()) return <span>{text}</span>
    const safeTerm = escapeRegExp(term.trim())
    const parts = text.split(new RegExp(`(${safeTerm})`, 'gi'))
    return (
      <span>
        {parts.map((part, i) =>
          part.toLowerCase() === term.trim().toLowerCase() ? (
            <mark
              key={i}
              className="rounded bg-primary/15 px-0.5 text-foreground"
            >
              {part}
            </mark>
          ) : (
            <span key={i}>{part}</span>
          )
        )}
      </span>
    )
  }

  return (
    <div className="space-y-6 animate-fade-enter">
      <PageHeader
        title="Search passages"
        description="Hybrid semantic and keyword search across indexed PDF chunks"
      />

      {/* Search controls */}
      <Card>
        <CardContent className="p-5">
          <form onSubmit={handleSearch} className="grid gap-4 md:grid-cols-[1fr_240px_auto] md:items-end">
            <div>
              <Label htmlFor="search-query">Query</Label>
              <div className="relative">
                <SearchIcon
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground"
                  strokeWidth={1.5}
                />
                <Input
                  id="search-query"
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search terms, clauses, or concepts"
                  className="pl-9"
                  disabled={loading}
                />
              </div>
            </div>

            <div>
              <Label htmlFor="doc-filter">Document filter</Label>
              <Select
                id="doc-filter"
                value={selectedDocId}
                onChange={(e) => setSelectedDocId(e.target.value)}
                disabled={loading}
              >
                <option value="">All documents</option>
                {documents.map((doc) => (
                  <option key={doc.id} value={doc.id}>
                    {doc.file_name}
                  </option>
                ))}
              </Select>
            </div>

            <Button type="submit" isLoading={loading} disabled={!query.trim()} className="h-10">
              {loading ? 'Searching' : 'Search'}
            </Button>
          </form>
        </CardContent>
      </Card>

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

      {/* Results */}
      <Card className="overflow-hidden">
        {results.length === 0 && !loading && submittedQuery ? (
          <EmptyState
            icon={SearchIcon}
            title="No matching passages"
            description="Try broader keywords or remove the document filter"
          />
        ) : results.length === 0 && !loading ? (
          <EmptyState
            icon={SearchIcon}
            title="Ready to search"
            description="Enter a phrase or question above to locate relevant passages"
          />
        ) : (
          <>
            <div className="flex items-center justify-between border-b border-border px-5 py-3 bg-raised/50">
              <span className="text-xs font-medium text-secondary-text">
                Passages for <span className="text-foreground">“{submittedQuery}”</span>
              </span>
              <span className="font-mono text-xs text-muted-foreground tabular-figures">
                {results.length} shown
              </span>
            </div>

            <div className="divide-y divide-border">
              {results.map((result, index) => (
                <div
                  key={`${result.id}-${index}`}
                  className="p-5 hover:bg-raised/30 transition-colors duration-150 ease-unslop"
                >
                  <div className="flex items-start gap-4">
                    <span className="mt-0.5 flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-md border border-border bg-background font-mono text-xs font-medium text-secondary-text tabular-figures">
                      {index + 1}
                    </span>

                    <div className="min-w-0 flex-1 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <FileText
                            className="h-4 w-4 flex-shrink-0 text-muted-foreground"
                            strokeWidth={1.5}
                          />
                          <span className="truncate text-sm font-medium text-foreground">
                            {result.metadata.file_name || 'Unknown document'}
                          </span>
                          <CitationTag>
                            {formatPageRange(result.metadata.page_start, result.metadata.page_end)}
                            {result.metadata.chunk_index != null
                              ? ` · #${result.metadata.chunk_index}`
                              : ''}
                          </CitationTag>
                        </div>

                        <span className="font-mono text-xs font-medium text-accent-ink tabular-figures">
                          {formatScorePercent(result.score)} match
                        </span>
                      </div>

                      <div className="border-l-2 border-primary/70 pl-3.5 text-sm leading-6 text-foreground/95">
                        {highlightText(result.text.substring(0, 500), submittedQuery)}
                        {result.text.length > 500 && (
                          <span className="text-muted-foreground">…</span>
                        )}
                      </div>

                      {(result.vector_score !== null || result.bm25_score !== null) && (
                        <div className="flex flex-wrap items-center gap-4 font-mono text-[11px] text-muted-foreground tabular-figures">
                          {result.vector_score !== null && (
                            <span>Vector {formatScorePercent(result.vector_score)}</span>
                          )}
                          {result.bm25_score !== null && (
                            <span>Keyword {formatScorePercent(result.bm25_score)}</span>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {hasMore && (
              <div className="border-t border-border p-4 text-center">
                <Button
                  variant="outline"
                  onClick={handleLoadMore}
                  isLoading={loading}
                  className="w-full sm:w-auto"
                >
                  {loading ? 'Loading' : 'Load more passages'}
                </Button>
              </div>
            )}
          </>
        )}
      </Card>
    </div>
  )
}
