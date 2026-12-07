import { cn } from '../../utils/cn'
import type { DocumentStatus } from '../../types'

const statusMeta: Record<DocumentStatus, { label: string; dot: string; text: string }> = {
  ready: {
    label: 'Ready',
    dot: 'bg-positive',
    text: 'text-foreground',
  },
  processing: {
    label: 'Processing',
    dot: 'bg-warning',
    text: 'text-foreground',
  },
  uploaded: {
    label: 'Queued',
    dot: 'bg-muted-foreground',
    text: 'text-secondary-text',
  },
  failed: {
    label: 'Failed',
    dot: 'bg-destructive',
    text: 'text-destructive',
  },
}

export function StatusBadge({
  status,
  className,
}: {
  status: DocumentStatus
  className?: string
}) {
  const meta = statusMeta[status] || statusMeta.uploaded
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-md border border-border bg-background px-2 py-0.5 text-xs font-medium',
        meta.text,
        className
      )}
    >
      <span className={cn('h-1.5 w-1.5 rounded-full', meta.dot)} aria-hidden="true" />
      {meta.label}
    </span>
  )
}

export function CitationTag({
  children,
  className,
}: {
  children: React.ReactNode
  className?: string
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded bg-raised px-1.5 py-0.5 font-mono text-[11px] font-medium text-accent-ink tabular-figures border border-border',
        className
      )}
    >
      {children}
    </span>
  )
}
