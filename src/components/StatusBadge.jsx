export default function StatusBadge({ label, variant = 'emerald', dot = true }) {
  const styles = {
    emerald: 'border-[#2D5A43]/25 bg-[#2D5A43]/8 text-[#2D5A43]',
    red: 'border-[#8C3A32]/25 bg-[#8C3A32]/8 text-[#8C3A32]',
    neutral: 'border-[#DDD4C4] bg-[#EFE9DD] text-[#6B6258]',
  }

  const dotStyles = {
    emerald: 'bg-[#2D5A43]',
    red: 'bg-[#8C3A32]',
    neutral: 'bg-[#6B6258]',
  }

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-medium leading-tight ${styles[variant] || styles.neutral}`}
    >
      {dot && (
        <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${dotStyles[variant] || dotStyles.neutral}`} />
      )}
      {label}
    </span>
  )
}
