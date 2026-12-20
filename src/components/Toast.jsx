import { CheckCircle2, AlertTriangle, X } from 'lucide-react'

export default function Toast({ toast, onDismiss }) {
  if (!toast) {
    return null
  }

  const isError = toast.variant === 'error'

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 left-4 right-4 z-50 mx-auto max-w-md sm:bottom-6 sm:left-auto sm:right-6 sm:mx-0 sm:w-full"
    >
      <div
        className={
          isError
            ? 'flex items-start gap-3 rounded-lg border border-[#DDD4C4] border-l-4 border-l-[#8C3A32] bg-[#FAF7F2] p-4 text-[#1C1917]'
            : 'flex items-start gap-3 rounded-lg border border-[#DDD4C4] border-l-4 border-l-[#2D5A43] bg-[#FAF7F2] p-4 text-[#1C1917]'
        }
      >
        <span
          className={
            isError
              ? 'mt-0.5 shrink-0 text-[#8C3A32]'
              : 'mt-0.5 shrink-0 text-[#2D5A43]'
          }
        >
          {isError ? <AlertTriangle className="h-4 w-4" /> : <CheckCircle2 className="h-4 w-4" />}
        </span>
        <div className="min-w-0 flex-1">
          {toast.title && (
            <div
              className={
                isError
                  ? 'text-xs font-semibold text-[#8C3A32]'
                  : 'text-xs font-semibold text-[#2D5A43]'
              }
            >
              {toast.title}
            </div>
          )}
          <div className="mt-0.5 text-sm font-medium leading-snug text-[#1C1917]">
            {toast.message}
          </div>
          {toast.detail && <div className="mt-0.5 text-xs text-[#6B6258]">{toast.detail}</div>}
        </div>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss notification"
          className="shrink-0 rounded-md p-1 text-[#6B6258] transition hover:bg-[#EFE9DD] hover:text-[#1C1917]"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  )
}
