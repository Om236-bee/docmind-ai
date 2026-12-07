import { Loader2 } from 'lucide-react'
import { BrandMark } from './BrandMark'

export default function LoadingScreen() {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-background">
      <div className="flex flex-col items-center gap-4">
        <BrandMark />
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.5} />
          <span>Loading workspace</span>
        </div>
      </div>
    </div>
  )
}
