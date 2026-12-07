import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { RefreshCw, Search as SearchIcon, MessageSquare, ArrowUpRight, Loader2 } from 'lucide-react'
import { api } from '../services/api'
import { formatDateTime, formatPageRange } from '../utils/format'
import { PageHeader } from '../components/ui/PageHeader'
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/Card'
import { Button } from '../components/ui/Button'
import { Input } from '../components/ui/Input'
import { CitationTag } from '../components/ui/Badge'
import { EmptyState, ErrorState } from '../components/ui/StatePanels'
import { MarkdownRenderer } from '../components/ui/MarkdownRenderer'

interface Conversation {
  id: string
  title: string
  created_at: string
  updated_at: string
}

interface Message {
  id: string
  role: string
  content: string
  sources?: Record<string, any>[] | null
  created_at: string
}

export default function History() {
  const navigate = useNavigate()
  const [search, setSearch] = useState('')
  const [selectedConversation, setSelectedConversation] = useState('')

  const {
    data: conversations = [],
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: ['conversations'],
    queryFn: async () => {
      const response = await api.get<Conversation[]>('/chat/conversations')
      return response.data
    },
  })

  const {
    data: messages = [],
    isLoading: messagesLoading,
    isError: messagesError,
  } = useQuery({
    queryKey: ['conversation-messages', selectedConversation],
    queryFn: async () => {
      const response = await api.get<Message[]>(
        `/chat/conversations/${selectedConversation}/messages`
      )
      return response.data
    },
    enabled: Boolean(selectedConversation),
  })

  const filteredConversations = conversations.filter((conversation) =>
    (conversation.title || 'Untitled thread').toLowerCase().includes(search.toLowerCase())
  )

  const selectedMeta = conversations.find((c) => c.id === selectedConversation)

  return (
    <div className="space-y-6 animate-fade-enter">
      <PageHeader
        title="Conversation history"
        description="Revisit previous document threads and inspect cited passages"
        actions={
          <Button variant="outline" onClick={() => refetch()}>
            <RefreshCw className="h-4 w-4" strokeWidth={1.5} />
            Refresh
          </Button>
        }
      />

      <div className="grid gap-6 lg:grid-cols-[320px_1fr] lg:items-start">
        {/* Conversation list */}
        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <CardTitle>Threads</CardTitle>
              <span className="font-mono text-xs text-muted-foreground tabular-figures">
                {conversations.length}
              </span>
            </div>
          </CardHeader>

          <CardContent className="space-y-3">
            <div className="relative">
              <SearchIcon
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground"
                strokeWidth={1.5}
              />
              <Input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter threads"
                className="h-9 pl-9"
              />
            </div>

            {isLoading && (
              <div className="flex items-center justify-center py-8 gap-2 text-xs text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.5} />
                <span>Loading threads</span>
              </div>
            )}

            {isError && (
              <ErrorState
                title="Unable to load history"
                description="Check your authentication and retry"
                onRetry={() => refetch()}
                className="py-6 px-2"
              />
            )}

            {!isLoading && !isError && filteredConversations.length === 0 && (
              <EmptyState
                icon={MessageSquare}
                title={conversations.length === 0 ? 'No threads yet' : 'No matching threads'}
                description={
                  conversations.length === 0
                    ? 'Start a chat to build your conversation archive'
                    : 'Clear or adjust your filter'
                }
                className="py-8 px-2"
              />
            )}

            <div className="max-h-[560px] space-y-1 overflow-y-auto scrollbar-thin">
              {filteredConversations.map((conversation) => {
                const active = selectedConversation === conversation.id
                return (
                  <button
                    key={conversation.id}
                    type="button"
                    onClick={() => setSelectedConversation(conversation.id)}
                    className={`w-full rounded-lg border px-3 py-2.5 text-left transition-colors duration-150 ease-unslop ${
                      active
                        ? 'border-border bg-raised text-foreground'
                        : 'border-transparent hover:bg-raised/60 text-secondary-text hover:text-foreground'
                    }`}
                  >
                    <p className="truncate text-sm font-medium text-foreground">
                      {conversation.title || 'Untitled thread'}
                    </p>
                    <p className="mt-1 font-mono text-[11px] text-muted-foreground tabular-figures">
                      {formatDateTime(conversation.updated_at)}
                    </p>
                  </button>
                )
              })}
            </div>
          </CardContent>
        </Card>

        {/* Transcript viewer */}
        <Card className="min-h-[420px]">
          <CardHeader className="flex flex-row items-center justify-between gap-4 border-b border-border pb-4">
            <div className="min-w-0">
              <CardTitle className="truncate">
                {selectedMeta?.title || (selectedConversation ? 'Thread transcript' : 'Select a thread')}
              </CardTitle>
            </div>
            {selectedConversation && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => navigate(`/chat?conversation=${selectedConversation}`)}
              >
                <span>Continue in Chat</span>
                <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={1.5} />
              </Button>
            )}
          </CardHeader>

          <CardContent className="p-5">
            {!selectedConversation && (
              <EmptyState
                icon={MessageSquare}
                title="No thread selected"
                description="Choose a conversation on the left to review messages and source citations"
                className="py-20"
              />
            )}

            {selectedConversation && messagesLoading && (
              <div className="flex items-center justify-center py-16 gap-2 text-xs text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.5} />
                <span>Loading messages</span>
              </div>
            )}

            {selectedConversation && messagesError && (
              <ErrorState
                title="Unable to load messages"
                description="Try selecting the conversation again"
              />
            )}

            {selectedConversation &&
              !messagesLoading &&
              !messagesError &&
              messages.length === 0 && (
                <EmptyState
                  icon={MessageSquare}
                  title="Empty thread"
                  description="No messages were recorded in this conversation"
                />
              )}

            <div className="max-h-[620px] space-y-4 overflow-y-auto pr-1 scrollbar-thin">
              {messages.map((message) => {
                const isUser = message.role.toLowerCase() === 'user'
                return (
                  <div
                    key={message.id}
                    className={`rounded-xl border p-4 ${
                      isUser
                        ? 'border-border bg-raised/70'
                        : 'border-border bg-background'
                    }`}
                  >
                    <div className="mb-2.5 flex items-center justify-between gap-3">
                      <span className="text-xs font-medium capitalize text-secondary-text">
                        {message.role}
                      </span>
                      <span className="font-mono text-[11px] text-muted-foreground tabular-figures">
                        {formatDateTime(message.created_at)}
                      </span>
                    </div>

                    {isUser ? (
                      <p className="whitespace-pre-wrap break-words text-sm leading-6 text-foreground">
                        {message.content}
                      </p>
                    ) : (
                      <MarkdownRenderer content={message.content} />
                    )}

                    {message.sources && message.sources.length > 0 && (
                      <details className="mt-3 border-t border-border pt-3">
                        <summary className="cursor-pointer text-xs font-medium text-secondary-text hover:text-foreground">
                          Sources ({message.sources.length})
                        </summary>
                        <div className="mt-2.5 space-y-2">
                          {message.sources.map((src, idx) => (
                            <div
                              key={idx}
                              className="rounded-lg border border-border border-l-2 border-l-primary bg-card p-3 space-y-1"
                            >
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-xs font-medium text-foreground">
                                  {src.file_name || 'Document'}
                                </span>
                                {(src.page_start != null || src.page != null) && (
                                  <CitationTag>
                                    {formatPageRange(src.page_start ?? src.page, src.page_end)}
                                    {src.chunk_index != null ? ` · #${src.chunk_index}` : ''}
                                  </CitationTag>
                                )}
                              </div>
                              {src.snippet && (
                                <p className="text-xs leading-5 text-secondary-text">
                                  {src.snippet}
                                </p>
                              )}
                            </div>
                          ))}
                        </div>
                      </details>
                    )}
                  </div>
                )
              })}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
