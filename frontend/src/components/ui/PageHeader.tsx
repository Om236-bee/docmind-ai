import { cn } from '../../utils/cn'

export function PageHeader({
  title,
  description,
  actions,
  className,
}: {
  title: string
  description?: string
  actions?: React.ReactNode
  className?: string
}) {
  return (
    <div
      className={cn(
        'flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between pb-6 border-b border-border',
        className
      )}
    >
      <div className="space-y-1">
        <h1 className="text-2xl sm:text-[28px] font-medium leading-tight text-foreground">
          {title}
        </h1>
        {description && (
          <p className="text-sm text-secondary-text max-w-2xl">{description}</p>
        )}
      </div>
      {actions && <div className="flex items-center gap-2 flex-shrink-0">{actions}</div>}
    </div>
  )
}
