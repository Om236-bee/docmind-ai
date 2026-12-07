import { useState } from 'react'
import { useQuery, useMutation } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import { Braces, Copy, Check } from 'lucide-react'
import { api } from '../services/api'
import { PageHeader } from '../components/ui/PageHeader'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '../components/ui/Card'
import { Button } from '../components/ui/Button'
import { Label, Select, Textarea } from '../components/ui/Input'
import { EmptyState } from '../components/ui/StatePanels'

interface Document {
  id: string
  file_name: string
  status: string
}

interface DocumentsResponse {
  documents: Document[]
  total: number
  page: number
  page_size: number
}

interface ExtractResponse {
  document_id: string
  file_name: string
  extracted_information: Record<string, unknown>
}

function StructuredValue({ value }: { value: unknown }) {
  if (value === null || value === undefined) {
    return <span className="font-mono text-xs text-muted-foreground">null</span>
  }
  if (typeof value === 'boolean' || typeof value === 'number') {
    return <span className="font-mono text-xs text-foreground tabular-figures">{String(value)}</span>
  }
  if (typeof value === 'string') {
    return <span className="text-sm text-foreground break-words">{value}</span>
  }
  if (Array.isArray(value)) {
    if (value.length === 0) {
      return <span className="font-mono text-xs text-muted-foreground">Empty list</span>
    }
    if (value.every((item) => typeof item !== 'object' || item === null)) {
      return (
        <ul className="list-disc pl-4 space-y-1 text-sm text-foreground">
          {value.map((item, idx) => (
            <li key={idx}>{String(item)}</li>
          ))}
        </ul>
      )
    }
    return (
      <div className="space-y-2">
        {value.map((item, idx) => (
          <div key={idx} className="rounded-lg border border-border bg-background p-3">
            <StructuredValue value={item} />
          </div>
        ))}
      </div>
    )
  }
  if (typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>)
    if (entries.length === 0) {
      return <span className="font-mono text-xs text-muted-foreground">Empty object</span>
    }
    return (
      <dl className="divide-y divide-border">
        {entries.map(([k, v]) => (
          <div key={k} className="py-2 first:pt-0 last:pb-0 grid gap-1 sm:grid-cols-[180px_1fr] sm:gap-4">
            <dt className="font-mono text-xs font-medium text-secondary-text break-words">
              {k}
            </dt>
            <dd className="min-w-0">
              <StructuredValue value={v} />
            </dd>
          </div>
        ))}
      </dl>
    )
  }
  return <span className="text-sm">{String(value)}</span>
}

export default function Extract() {
  const [documentId, setDocumentId] = useState('')
  const [prompt, setPrompt] = useState(
    'Extract names, roll numbers, subject names, marks, and result status.'
  )
  const [viewMode, setViewMode] = useState<'structured' | 'json'>('structured')
  const [copied, setCopied] = useState(false)

  const { data, isLoading, isError } = useQuery({
    queryKey: ['documents'],
    queryFn: async () => {
      const response = await api.get<DocumentsResponse>('/documents')
      return response.data.documents
    },
  })

  const readyDocuments = (data || []).filter(
    (doc) => doc.status.toLowerCase() === 'ready'
  )

  const extractMutation = useMutation({
    mutationFn: async () => {
      const response = await api.post<ExtractResponse>('/extract', {
        document_id: documentId,
        extraction_prompt: prompt,
      })
      return response.data
    },
    onSuccess: () => toast.success('Information extracted'),
    onError: (error: any) => {
      toast.error(error.response?.data?.detail || 'Information extraction failed')
    },
  })

  const handleExtract = () => {
    if (!documentId) {
      toast.error('Select a document first')
      return
    }
    if (!prompt.trim()) {
      toast.error('Enter extraction instructions')
      return
    }
    extractMutation.mutate()
  }

  const result = extractMutation.data

  const copyResults = async () => {
    if (!result) return
    try {
      await navigator.clipboard.writeText(
        JSON.stringify(result.extracted_information, null, 2)
      )
      setCopied(true)
      toast.success('JSON copied')
      setTimeout(() => setCopied(false), 1800)
    } catch {
      toast.error('Unable to copy results')
    }
  }

  return (
    <div className="space-y-6 animate-fade-enter">
      <PageHeader
        title="Extract fields"
        description="Pull structured records and JSON schemas from uploaded PDFs"
      />

      <div className="grid gap-6 lg:grid-cols-[360px_1fr] lg:items-start">
        <Card>
          <CardHeader>
            <CardTitle>Extraction schema</CardTitle>
            <CardDescription>Specify the document and target fields</CardDescription>
          </CardHeader>

          <CardContent className="space-y-4">
            <div>
              <Label htmlFor="extract-document">Document</Label>
              <Select
                id="extract-document"
                value={documentId}
                onChange={(e) => setDocumentId(e.target.value)}
                disabled={isLoading || readyDocuments.length === 0}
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

              {isError && (
                <p className="mt-1.5 text-xs text-destructive">
                  Unable to load documents. Check your authentication
                </p>
              )}

              {!isLoading && !isError && readyDocuments.length === 0 && (
                <p className="mt-1.5 text-xs text-secondary-text">
                  No ready documents found. Upload a PDF first
                </p>
              )}
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <Label htmlFor="extract-prompt" className="mb-0">
                  Extraction prompt
                </Label>
                <span className="font-mono text-[11px] text-muted-foreground tabular-figures">
                  {prompt.length}/2000
                </span>
              </div>

              <Textarea
                id="extract-prompt"
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                rows={5}
                maxLength={2000}
                placeholder="Describe the fields or table columns to extract"
              />
            </div>

            <Button
              onClick={handleExtract}
              isLoading={extractMutation.isPending}
              disabled={!documentId || !prompt.trim()}
              className="w-full"
            >
              <Braces className="h-4 w-4" strokeWidth={1.5} />
              {extractMutation.isPending ? 'Extracting' : 'Extract fields'}
            </Button>
          </CardContent>
        </Card>

        <Card className="min-h-[380px]">
          {!result ? (
            <EmptyState
              icon={Braces}
              title="No extracted output yet"
              description="Choose a document and describe the fields you want to pull into structured JSON"
              className="py-20"
            />
          ) : (
            <>
              <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-border pb-4">
                <div className="min-w-0">
                  <CardTitle className="truncate">{result.file_name}</CardTitle>
                  <CardDescription className="mt-0.5">Extracted output</CardDescription>
                </div>

                <div className="flex items-center gap-2">
                  <div className="inline-flex rounded-lg border border-border bg-background p-0.5">
                    <button
                      type="button"
                      onClick={() => setViewMode('structured')}
                      className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                        viewMode === 'structured'
                          ? 'bg-raised text-foreground'
                          : 'text-secondary-text hover:text-foreground'
                      }`}
                    >
                      Structured
                    </button>
                    <button
                      type="button"
                      onClick={() => setViewMode('json')}
                      className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                        viewMode === 'json'
                          ? 'bg-raised text-foreground'
                          : 'text-secondary-text hover:text-foreground'
                      }`}
                    >
                      Raw JSON
                    </button>
                  </div>

                  <Button variant="outline" size="sm" onClick={copyResults}>
                    {copied ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-positive" strokeWidth={1.5} />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" strokeWidth={1.5} />
                        <span>Copy JSON</span>
                      </>
                    )}
                  </Button>
                </div>
              </CardHeader>

              <CardContent className="p-5">
                {viewMode === 'structured' ? (
                  <div className="rounded-lg border border-border bg-card p-4">
                    <StructuredValue value={result.extracted_information} />
                  </div>
                ) : (
                  <pre className="max-h-[560px] overflow-auto whitespace-pre-wrap break-words rounded-lg border border-border bg-background p-4 font-mono text-xs leading-6 text-foreground scrollbar-thin">
                    {JSON.stringify(result.extracted_information, null, 2)}
                  </pre>
                )}
              </CardContent>
            </>
          )}
        </Card>
      </div>
    </div>
  )
}
