import type { ReactNode } from 'react';
import { LoaderCircle, RefreshCw, WifiOff } from 'lucide-react';

export function Spinner({ size = 18, className = '' }: { size?: number; className?: string }) {
  return <LoaderCircle size={size} className={`spin ${className}`.trim()} aria-hidden="true" />;
}

interface EmptyStateProps {
  icon: ReactNode;
  title: string;
  action?: ReactNode;
  compact?: boolean;
  className?: string;
}

export function EmptyState({ icon, title, action, compact = false, className = '' }: EmptyStateProps) {
  return (
    <div className={`empty-state ${compact ? 'empty-state--compact' : ''} ${className}`.trim()}>
      <span className="empty-state__icon" aria-hidden="true">
        {icon}
      </span>
      <p className="empty-state__title">{title}</p>
      {action ? <div className="empty-state__action">{action}</div> : null}
    </div>
  );
}

interface ErrorStateProps {
  message: string;
  onRetry?: () => void;
  retryLabel?: string;
  retryDisabled?: boolean;
  compact?: boolean;
  className?: string;
}

export function ErrorState({
  message,
  onRetry,
  retryLabel = '重试',
  retryDisabled = false,
  compact = false,
  className = '',
}: ErrorStateProps) {
  return (
    <div className={`empty-state empty-state--error ${compact ? 'empty-state--compact' : ''} ${className}`.trim()} role="alert">
      <span className="empty-state__icon" aria-hidden="true">
        <WifiOff size={22} />
      </span>
      <p className="empty-state__title">{message}</p>
      {onRetry ? (
        <div className="empty-state__action">
          <button type="button" className="btn btn--soft btn--sm" onClick={onRetry} disabled={retryDisabled}>
            <RefreshCw size={14} aria-hidden="true" />
            {retryLabel}
          </button>
        </div>
      ) : null}
    </div>
  );
}
