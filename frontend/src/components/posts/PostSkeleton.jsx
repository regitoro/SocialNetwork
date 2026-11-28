// Tarjeta "fantasma" mientras cargan los posts (misma forma que PostCard)
function PostSkeleton() {
  return (
    <div
      aria-hidden="true"
      className="animate-pulse rounded-[var(--radius-card)] border border-line bg-surface p-4 sm:p-5"
    >
      <div className="flex items-center gap-3">
        <div className="size-10 rounded-full bg-gray-200" />
        <div className="flex-1 space-y-2">
          <div className="h-3 w-32 rounded bg-gray-200" />
          <div className="h-2.5 w-24 rounded bg-gray-200" />
        </div>
      </div>
      <div className="mt-4 space-y-2">
        <div className="h-3 rounded bg-gray-200" />
        <div className="h-3 w-5/6 rounded bg-gray-200" />
        <div className="h-3 w-2/3 rounded bg-gray-200" />
      </div>
      <div className="mt-4 flex gap-6 border-t border-line pt-3">
        <div className="h-3 w-12 rounded bg-gray-200" />
        <div className="h-3 w-12 rounded bg-gray-200" />
      </div>
    </div>
  )
}

export default PostSkeleton
