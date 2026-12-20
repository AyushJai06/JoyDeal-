import { AlertCircle } from 'lucide-react';

export function ErrorMessage({ message, onRetry }) {
  if (!message) return null;
  return (
    <div className="border border-crimson/30 bg-red-50/70 px-4 py-4 flex items-start gap-3 text-sm text-crimson">
      <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
      <div className="flex-1 space-y-2">
        <p>{message}</p>
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="text-xs font-semibold uppercase tracking-wider underline hover:text-charcoal"
          >
            Try Again
          </button>
        )}
      </div>
    </div>
  );
}
