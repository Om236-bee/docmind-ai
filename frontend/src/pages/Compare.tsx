import { useState } from 'react'
import { useQuery, useMutation } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import { GitCompare, Copy, Check } from 'lucide-react'
import { api } from '../services/api'
import { PageHeader } from '../components/ui/PageHeader'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '../components/ui/Card'
import { Button } from '../components/ui/Button'
import { Label, Select } from '../components/ui/Input'
import { EmptyState } from '../components/ui/StatePanels'
import { MarkdownRenderer } from '../components/ui/MarkdownRenderer'

interface Document {
  id: string
  file_name: string
  status: string
  pages?: number
}

interface DocumentsResponse {
  documents: Document[]
  total: number
  page: number
  page_size: number
}

interface CompareResponse {
  documents: {
    id: string
    file_name: string
  }[]
  comparison: string
}

export default function Compare() {
  const [firstDocument, setFirstDocument] = useState('')
  const [secondDocument, setSecondDocument] = useState('')
  const [copied, setCopied] = useState(false)

  const { data, isLoading, isError } = useQuery({
    queryKey: ['documents'],
    queryFn: async () => {
      const response = await api.get<DocumentsResponse>('/documents')
      return response.data.documents
    },
  })

  const readyDocuments = (data || []).filter(
    (document) => document.status.toLowerCase() === 'ready'
  )

  const compareMutation = useMutation({
    mutationFn: async () => {
      const response = await api.post<CompareResponse>('/compare', {
        document_ids: [firstDocument, secondDocument],
      })
      return response.data
    },
    onSuccess: () => {
      toast.success('Comparison complete')
    },
    onError: (error: any) => {
      const message = error.response?.data?.detail || 'Failed to compare documents'
      toast.error(message)
    },
  })

  const handleCompare = () => {
    if (!firstDocument || !secondDocument) {
      toast.error('Select both documents')
      return
    }
    if (firstDocument === secondDocument) {
      toast.error('Select two different documents')
      return
    }
    compareMutation.mutate()
  }

  const result = compareMutation.data

  const handleCopy = async () => {
    if (!result) return
    await navigator.clipboard.writeText(result.comparison)
    setCopied(true)
    toast.success('Comparison copied')
    setTimeout(() => setCopied(false), 1800)
  }

  return (
    <div className="space-y-6 animate-fade-enter">
      <PageHeader
        title="Compare documents"
        description="Contrast clauses, metrics, and themes across two indexed PDFs"
      />

      <Card>
        <CardHeader>
          <CardTitle>Select document pair</CardTitle>
          <CardDescription>Choose two distinct ready PDFs</CardDescription>
        </CardHeader>

        <CardContent className="space-y-5">
          {isLoading && (
            <p className="text-xs text-muted-foreground">Loading documents</p>
          )}

          {isError && (
            <p className="text-xs text-destructive">
              Unable to load documents. Check your authentication and retry
            </p>
          )}

          {!isLoading && !isError && readyDocuments.length < 2 && (
            <p className="text-xs text-secondary-text">
              At least two ready documents are required to run a comparison
            </p>
          )}

          {!isLoading && readyDocuments.length >= 2 && (
            <div className="grid gap-4 md:grid-cols-[1fr_1fr_auto] md:items-end">
              <div>
                <Label htmlFor="first-document">First document</Label>
                <Select
                  id="first-document"
                  value={firstDocument}
                  onChange={(event) => setFirstDocument(event.target.value)}
                >
                  <option value="">Select first document</option>
                  {readyDocuments.map((document) => (
                    <option key={document.id} value={document.id}>
                      {document.file_name}
                    </option>
                  ))}
                </Select>
              </div>

              <div>
                <Label htmlFor="second-document">Second document</Label>
                <Select
                  id="second-document"
                  value={secondDocument}
                  onChange={(event) => setSecondDocument(event.target.value)}
                >
                  <option value="">Select second document</option>
                  {readyDocuments.map((document) => (
                    <option key={document.id} value={document.id}>
                      {document.file_name}
                    </option>
                  ))}
                </Select>
              </div>

              <Button
                onClick={handleCompare}
                isLoading={compareMutation.isPending}
                disabled={!firstDocument || !secondDocument}
                className="h-10"
              >
                <GitCompare className="h-4 w-4" strokeWidth={1.5} />
                {compareMutation.isPending ? 'Comparing' : 'Compare'}
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      <Card className="min-h-[320px]">
        {!result ? (
          <EmptyState
            icon={GitCompare}
            title="No comparison generated"
            description="Pick two documents above to review similarities and key differences"
            className="py-16"
          />
        ) : (
          <>
            <CardHeader className="flex flex-row items-start justify-between gap-4 border-b border-border pb-4">
              <div className="min-w-0">
                <CardTitle>Comparison report</CardTitle>
                <CardDescription className="mt-1 truncate">
                  {result.documents.map((doc) => doc.file_name).join(' vs ')}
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
              <MarkdownRenderer content={result.comparison} />
            </CardContent>
          </>
        )}
      </Card>
    </div>
  )
}
