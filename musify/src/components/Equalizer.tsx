export function Equalizer({ active = true, className = '' }: { active?: boolean; className?: string }) {
  return (
    <span className={`eq ${active ? 'is-active' : ''} ${className}`.trim()} aria-hidden="true">
      <span />
      <span />
      <span />
    </span>
  );
}
