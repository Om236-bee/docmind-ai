import { cn } from '../../utils/cn'

export function Skeleton({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn('rounded-md bg-raised', className)}
      {...props}
    />
  )
}
