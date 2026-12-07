import { cn } from '../utils/cn'

export function BrandMark({
  className,
  showWordmark = true,
}: {
  className?: string
  showWordmark?: boolean
}) {
  return (
    <div className={cn('inline-flex items-center gap-2.5', className)}>
      <svg
        width="24"
        height="24"
        viewBox="0 0 24 24"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="h-6 w-6 flex-shrink-0 text-primary"
        aria-hidden="true"
      >
        <rect
          x="3"
          y="3"
          width="14"
          height="18"
          rx="2.5"
          stroke="currentColor"
          strokeWidth="1.75"
        />
        <path
          d="M7 8H13M7 12H13M7 16H10.5"
          stroke="currentColor"
          strokeWidth="1.75"
          strokeLinecap="round"
        />
        <path
          d="M17 7.5H19.5C20.3284 7.5 21 8.17157 21 9V19C21 19.8284 20.3284 20.5 19.5 20.5H17"
          stroke="currentColor"
          strokeWidth="1.75"
          strokeLinecap="round"
        />
      </svg>
      {showWordmark && (
        <span className="text-[16px] font-semibold leading-none tracking-[-0.01em] text-foreground">
          DocuMind AI
        </span>
      )}
    </div>
  )
}
