import { useState } from 'react'
import { useQuery, useMutation } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import { BookOpenText, FileText, Copy, Check, AlertTriangle } from 'lucide-react'
import { api } from '../services/api'
import type { Document } from '../types'
import { PageHeader } from '../components/ui/PageHeader'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '../components/ui/Card'
import { Button } from '../components/ui/Button'
import { Label, Select } from '../components/ui/Input'
import { EmptyState } from '../components/ui/StatePanels'
import { MarkdownRenderer } from '../components/ui/MarkdownRenderer'

interface SummaryResponse {
  document_id: string
  file_name: string
  summary_length: string
  summary: string
}

export default function Summarizer() {
  const [documentId, setDocumentId] = useState('')
  const [summary, setSummary] = useState<SummaryResponse | null>(null)
  const [copied, setCopied] = useState(false)

  const {
    data: documents = [],
    isLoading,
    error,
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

  const summarizeMutation = useMutation({
    mutationFn: async (id: string) => {
      const response = await api.post<SummaryResponse>(`/summarize/${id}`, {
        length: 'detailed',
      })
      return response.data
    },
    onSuccess: (data) => {
      setSummary(data)
      toast.success('Summary generated')
    },
    onError: (err: any) => {
      toast.error(err.response?.data?.detail || 'Failed to generate summary')
    },
  })

  const handleSummarize = () => {
    if (!documentId) {
      toast.error('Select a document first')
      return
    }
    setSummary(null)
    summarizeMutation.mutate(documentId)
  }

  const handleCopy = async () => {
    if (!summary?.summary) return
    await navigator.clipboard.writeText(summary.summary)
    setCopied(true)
    toast.success('Summary copied')
    setTimeout(() => setCopied(false), 1800)
  }

  const readyDocuments = documents.filter((doc) => doc.status === 'ready')

  return (
    <div className="space-y-6 animate-fade-enter">
      <PageHeader
        title="Summarize document"
        description="Produce structured, detailed briefs from indexed PDFs"
      />

      <div className="grid gap-6 lg:grid-cols-[340px_1fr] lg:items-start">
        {/* Controls */}
        <Card>
          <CardHeader>
            <CardTitle>Source document</CardTitle>
            <CardDescription>Choose a ready PDF to summarize</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <Label htmlFor="summarize-doc">Document</Label>
              <Select
                id="summarize-doc"
                value={documentId}
                onChange={(e) => setDocumentId(e.target.value)}
                disabled={isLoading || summarizeMutation.isPending}
              >
                <option value="">
                  {isLoading ? 'Loading documents' : 'Choose a PDF document'}
                </option>
                {readyDocuments.map((doc) => (
                  <option key={doc.id} value={doc.id}>
                    {doc.file_name}
                  </option>
                ))}
              </Select>
            </div>

            {error && (
              <p className="text-xs text-destructive">
                Unable to load documents. Refresh and try again
              </p>
            )}

            {!isLoading && !error && readyDocuments.length === 0 && (
              <p className="text-xs text-secondary-text">
                No indexed documents available yet. Upload a PDF and wait until its status is Ready
              </p>
            )}

            <Button
              onClick={handleSummarize}
              isLoading={summarizeMutation.isPending}
              disabled={!documentId || readyDocuments.length === 0}
              className="w-full"
            >
              <BookOpenText className="h-4 w-4" strokeWidth={1.5} />
              {summarizeMutation.isPending ? 'Generating summary' : 'Generate summary'}
            </Button>

            {summarizeMutation.isError && (
              <div className="rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive space-y-1">
                <div className="flex items-center gap-1.5 font-medium">
                  <AlertTriangle className="h-4 w-4" strokeWidth={1.5} />
                  <span>Summary failed</span>
                </div>
                <p className="text-destructive/90">
                  Ensure the backend is running and the document is indexed
                </p>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Output reading pane */}
        <Card className="min-h-[360px]">
          {!summary ? (
            <EmptyState
              icon={FileText}
              title="No summary generated yet"
              description="Select a document on the left and run Generate summary to read the brief here"
              className="py-20"
            />
          ) : (
            <>
              <CardHeader className="flex flex-row items-start justify-between gap-4 border-b border-border pb-4">
                <div className="min-w-0">
                  <CardTitle className="truncate">{summary.file_name}</CardTitle>
                  <CardDescription className="mt-0.5 capitalize">
                    {summary.summary_length} summary
                  </CardDescription>
                </div>
                <Button variant="outline" size="sm" onClick={handleCopy}>
                  {copied ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-positive" strokeWidth={1.5} />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" strokeWidth={1.5} />
                      <span>Copy</span>
                    </>
                  )}
                </Button>
              </CardHeader>
              <CardContent className="p-6">
                <MarkdownRenderer content={summary.summary} />
              </CardContent>
            </>
          )}
        </Card>
      </div>
    </div>
  )
}
