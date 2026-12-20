import { Link, Navigate } from 'react-router-dom';
import { LogOut, Package, Shield, User } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { LoadingSpinner } from '../components/LoadingSpinner';

export function MyAccountPage() {
  const { user, loading, isAdmin, logout } = useAuth();

  if (loading) return <LoadingSpinner label="Loading account..." />;
  if (!user) return <Navigate to="/login" replace />;

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-14 space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-sand pb-6">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-gold-dark">
            My Account
          </p>
          <h1 className="font-serif text-4xl sm:text-5xl font-medium mt-1">{user.name}</h1>
          <p className="text-sm text-muted">{user.email}</p>
        </div>
        <button onClick={logout} className="btn-outline py-2 px-4">
          <LogOut className="w-4 h-4" /> Logout
        </button>
      </div>

      <div className="grid sm:grid-cols-2 gap-5">
        <div className="bg-surface border border-sand p-6 space-y-2">
          <User className="w-5 h-5 text-gold" />
          <h2 className="font-serif text-2xl">Profile Details</h2>
          <p className="text-xs text-muted">Role: <strong className="text-charcoal">{user.role}</strong></p>
          <p className="text-xs text-muted">Phone: {user.phone || 'Not provided'}</p>
          <p className="text-xs text-muted pt-2">
            Address &amp; profile update APIs (<code>/api/users</code>) are scheduled for the next phase.
          </p>
        </div>

        <Link to="/orders" className="bg-surface border border-sand p-6 space-y-2 hover:border-charcoal transition-colors block">
          <Package className="w-5 h-5 text-gold" />
          <h2 className="font-serif text-2xl">My Orders</h2>
          <p className="text-xs text-muted">View upcoming order history and shipment tracking module.</p>
        </Link>

        {isAdmin && (
          <Link to="/admin" className="bg-charcoal text-white border border-charcoal p-6 space-y-2 sm:col-span-2 block">
            <Shield className="w-5 h-5 text-gold" />
            <h2 className="font-serif text-2xl">Admin Dashboard</h2>
            <p className="text-xs text-white/70">Manage products, categories, overview stats, and future admin modules.</p>
          </Link>
        )}
      </div>
    </div>
  );
}
