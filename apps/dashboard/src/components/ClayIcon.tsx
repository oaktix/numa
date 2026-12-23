import type { LucideIcon } from 'lucide-react';

export type ClayTone = 'blue' | 'green' | 'yellow' | 'red' | 'neutral';

export function ClayIcon({
  icon: Icon,
  tone = 'neutral',
  size = 'md',
}: {
  icon: LucideIcon;
  tone?: ClayTone;
  size?: 'sm' | 'md' | 'lg';
}) {
  const iconPx = size === 'sm' ? 16 : size === 'lg' ? 28 : 22;
  return (
    <span className={`clay-icon clay-icon-${size} clay-${tone}`} aria-hidden="true">
      <Icon size={iconPx} strokeWidth={2} />
    </span>
  );
}
