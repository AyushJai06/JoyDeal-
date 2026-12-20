import { Link, Navigate } from 'react-router-dom';
import { Package, Wrench } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { LoadingSpinner } from '../components/LoadingSpinner';

export function MyOrdersPage() {
  const { user, loading } = useAuth();

  if (loading) return <LoadingSpinner label="Checking session..." />;
  if (!user) return <Navigate to="/login" replace />;

  return (
    <div className="max-w-3xl mx-auto px-4 py-16 text-center space-y-5">
      <Package className="w-10 h-10 text-gold mx-auto" />
      <h1 className="font-serif text-4xl sm:text-5xl font-medium">My Orders</h1>
      <div className="bg-surface border border-sand p-6 text-sm text-muted space-y-2 text-left">
        <p className="inline-flex items-center gap-2 font-semibold text-charcoal">
          <Wrench className="w-4 h-4 text-gold-dark" /> Backend Module Status: HTTP 501 Placeholder
        </p>
        <p>
          Order history routes under <code>/api/orders</code> are currently scaffolded placeholders while the database models (<code>Order</code>, <code>OrderItem</code>, <code>Payment</code>) are in place.
        </p>
      </div>
      <Link to="/shop" className="btn-primary">Browse Catalog</Link>
    </div>
  );
}
