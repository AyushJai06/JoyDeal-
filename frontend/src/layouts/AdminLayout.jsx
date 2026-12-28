import { Suspense } from 'react';
import { Link, Navigate, Outlet } from 'react-router-dom';
import { ExternalLink, LogOut, Shield } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { LoadingSpinner } from '../components/LoadingSpinner';
import { ChunkErrorBoundary } from '../components/ChunkErrorBoundary';

export function AdminLayout() {
  const { user, loading, isAdmin, logout } = useAuth();

  if (loading) return <LoadingSpinner label="Verifying admin access..." />;
  if (!user) return <Navigate to="/login" replace />;
  if (!isAdmin) {
    return (
      <div className="min-h-screen bg-ivory flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-surface border border-sand p-8 text-center space-y-4">
          <Shield className="w-10 h-10 text-crimson mx-auto" />
          <h1 className="font-serif text-3xl">Admin Access Required</h1>
          <p className="text-sm text-muted">
            Your account ({user.email}) does not have the <strong>ADMIN</strong> role.
          </p>
          <Link to="/" className="btn-primary">Return to Storefront</Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F3F0EA] flex flex-col">
      <header className="bg-charcoal text-white border-b border-white/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Link to="/admin" className="font-serif text-2xl font-semibold">
              Joydeal <span className="font-sans text-[10px] uppercase tracking-[0.2em] text-gold">Admin</span>
            </Link>
            <span className="hidden sm:inline text-xs text-white/50">| {user.email}</span>
          </div>
          <div className="flex items-center gap-4 text-xs">
            <Link to="/" className="inline-flex items-center gap-1.5 text-white/75 hover:text-white">
              <ExternalLink className="w-3.5 h-3.5" /> Storefront
            </Link>
            <button onClick={logout} className="inline-flex items-center gap-1.5 text-white/75 hover:text-gold">
              <LogOut className="w-3.5 h-3.5" /> Logout
            </button>
          </div>
        </div>
      </header>
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-8">
        <ChunkErrorBoundary>
          <Suspense fallback={<LoadingSpinner label="Loading admin dashboard..." />}>
            <Outlet />
          </Suspense>
        </ChunkErrorBoundary>
      </main>
    </div>
  );
}
