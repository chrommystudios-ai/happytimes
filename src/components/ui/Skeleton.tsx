import Card from './Card'

export function Skeleton({ className = '' }: { className?: string }) {
  return <div aria-hidden="true" className={`animate-pulse rounded-xl bg-berry/10 ${className}`} />
}

export function PageSkeleton() {
  return (
    <div role="status" aria-label="Loading page" className="mx-auto w-full max-w-5xl px-4 py-8">
      <Skeleton className="h-9 w-48 rounded-full" />
      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <Card key={i} className="grid gap-3">
            <Skeleton className="h-32 w-full rounded-2xl" />
            <Skeleton className="h-5 w-2/3" />
            <Skeleton className="h-4 w-1/2" />
          </Card>
        ))}
      </div>
    </div>
  )
}

export function DashboardSkeleton() {
  return (
    <div role="status" aria-label="Loading dashboard" className="grid gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Skeleton className="h-10 w-64 rounded-full" />
        <Skeleton className="h-10 w-28 rounded-full" />
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="grid gap-3 rounded-[22px] border border-berry/10 bg-cream p-5 shadow-soft">
            <Skeleton className="h-3.5 w-24" />
            <Skeleton className="h-7 w-28" />
            <Skeleton className="h-3 w-20" />
          </div>
        ))}
      </div>

      <div className="grid grid-cols-12 gap-4">
        <Card className="col-span-12 grid gap-4 lg:col-span-4">
          <Skeleton className="h-5 w-32" />
          <Skeleton className="mx-auto h-36 w-52 rounded-full" />
          <Skeleton className="h-4 w-3/4" />
        </Card>
        <Card className="col-span-12 grid gap-4 lg:col-span-8">
          <div className="flex items-center justify-between">
            <Skeleton className="h-5 w-40" />
            <Skeleton className="h-8 w-28 rounded-full" />
          </div>
          <Skeleton className="h-56 w-full rounded-2xl" />
        </Card>
      </div>
    </div>
  )
}

export function ListPageSkeleton({ tiles = 3, rows = 4 }: { tiles?: number; rows?: number }) {
  return (
    <div role="status" aria-label="Loading content" className="grid gap-5">
      {tiles > 0 && (
        <div className={`grid gap-3 ${tiles === 4 ? 'grid-cols-2 lg:grid-cols-4' : 'grid-cols-3'}`}>
          {Array.from({ length: tiles }).map((_, i) => (
            <div key={i} className="grid gap-2 rounded-[20px] border border-berry/10 bg-cream p-4 shadow-soft">
              <Skeleton className="h-3.5 w-24" />
              <Skeleton className="h-7 w-16" />
            </div>
          ))}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Skeleton className="h-10 w-56 rounded-full" />
        <Skeleton className="h-10 w-56 rounded-full" />
      </div>

      <Card className="grid gap-3">
        {Array.from({ length: rows }).map((_, i) => (
          <div key={i} className="flex items-center justify-between gap-3 border-b border-ink/10 pb-3 last:border-b-0 last:pb-0">
            <div className="flex flex-1 items-center gap-3">
              <Skeleton className="h-10 w-10 shrink-0 rounded-2xl" />
              <div className="grid flex-1 gap-1.5">
                <Skeleton className="h-4 w-44 max-w-full" />
                <Skeleton className="h-3 w-64 max-w-full" />
              </div>
            </div>
            <Skeleton className="h-8 w-20 rounded-full" />
          </div>
        ))}
      </Card>
    </div>
  )
}
