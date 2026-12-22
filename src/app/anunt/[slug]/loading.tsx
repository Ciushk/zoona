export default function ListingDetailLoading() {
  return (
    <div className="min-h-screen bg-[var(--bg)] pb-24 lg:pb-12">
      <div className="mx-auto max-w-7xl px-4 py-4 sm:px-6 sm:py-6">
        {/* Breadcrumb skeleton */}
        <div className="mb-4 flex items-center gap-2">
          <div className="h-4 w-16 animate-pulse rounded-md bg-[var(--surface-muted)]" />
          <div className="h-4 w-3 animate-pulse rounded-md bg-[var(--surface-muted)]" />
          <div className="h-4 w-28 animate-pulse rounded-md bg-[var(--surface-muted)]" />
          <div className="h-4 w-3 animate-pulse rounded-md bg-[var(--surface-muted)]" />
          <div className="h-4 w-40 animate-pulse rounded-md bg-[var(--surface-muted)]" />
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left column: Gallery + Title + Price + Details */}
          <div className="space-y-4 lg:col-span-7 xl:col-span-8">
            <div className="aspect-[4/3] w-full animate-pulse rounded-2xl bg-[var(--surface-muted)] sm:aspect-[16/10]" />

            <div className="flex gap-2 overflow-hidden">
              {[0, 1, 2, 3].map((idx) => (
                <div
                  key={idx}
                  className="h-16 w-20 shrink-0 animate-pulse rounded-xl bg-[var(--surface-muted)]"
                />
              ))}
            </div>

            <div className="space-y-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-6">
              <div className="flex items-start justify-between gap-4">
                <div className="h-7 w-3/4 animate-pulse rounded-lg bg-[var(--surface-muted)]" />
                <div className="h-9 w-16 shrink-0 animate-pulse rounded-xl bg-[var(--surface-muted)]" />
              </div>
              <div className="h-8 w-40 animate-pulse rounded-lg bg-[var(--surface-muted)]" />
              <div className="flex flex-wrap gap-2 pt-1">
                <div className="h-6 w-28 animate-pulse rounded-full bg-[var(--surface-muted)]" />
                <div className="h-6 w-24 animate-pulse rounded-full bg-[var(--surface-muted)]" />
              </div>
              <div className="space-y-2 pt-3">
                <div className="h-4 w-full animate-pulse rounded bg-[var(--surface-muted)]" />
                <div className="h-4 w-11/12 animate-pulse rounded bg-[var(--surface-muted)]" />
                <div className="h-4 w-4/5 animate-pulse rounded bg-[var(--surface-muted)]" />
              </div>
            </div>
          </div>

          {/* Right column: Seller card & actions */}
          <div className="space-y-4 lg:col-span-5 xl:col-span-4">
            <div className="space-y-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5">
              <div className="flex items-center gap-3">
                <div className="h-12 w-12 shrink-0 animate-pulse rounded-full bg-[var(--surface-muted)]" />
                <div className="flex-1 space-y-2">
                  <div className="h-4 w-36 animate-pulse rounded bg-[var(--surface-muted)]" />
                  <div className="h-3 w-24 animate-pulse rounded bg-[var(--surface-muted)]" />
                </div>
              </div>
              <div className="h-11 w-full animate-pulse rounded-xl bg-[var(--surface-muted)]" />
              <div className="h-11 w-full animate-pulse rounded-xl bg-[var(--surface-muted)]" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
