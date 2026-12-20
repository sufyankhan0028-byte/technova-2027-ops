import StatusBadge from './StatusBadge'

export default function PageShell({
  route,
  title,
  description,
  badgeLabel,
  badgeVariant = 'emerald',
  children,
}) {
  return (
    <section className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 sm:py-12">
      <div className="mb-8 flex flex-col gap-3 border-b border-[#DDD4C4] pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1.5">
          {route && <div className="text-xs font-medium text-[#6B6258]">{route}</div>}
          <h1 className="text-2xl font-semibold tracking-tight text-[#1C1917] sm:text-3xl">
            {title}
          </h1>
          <p className="max-w-2xl text-sm text-[#6B6258]">{description}</p>
        </div>
        {badgeLabel && (
          <div className="shrink-0">
            <StatusBadge label={badgeLabel} variant={badgeVariant} />
          </div>
        )}
      </div>
      {children}
    </section>
  )
}
