import { Loader2 } from 'lucide-react';

export function LoadingSpinner({ label = 'Loading...' }) {
  return (
    <div className="flex flex-col items-center justify-center py-14 gap-3 text-muted">
      <Loader2 className="w-7 h-7 animate-spin text-gold" />
      <p className="text-xs uppercase tracking-widest">{label}</p>
    </div>
  );
}
