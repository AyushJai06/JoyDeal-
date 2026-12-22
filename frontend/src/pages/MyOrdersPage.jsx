import { useState } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import { CheckCircle2, Package, Sparkles, XCircle } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useFetch } from '../hooks/useFetch';
import { orderService } from '../services/orderService';
import { formatINR } from '../services/api';
import { LoadingSpinner } from '../components/LoadingSpinner';
import { ErrorMessage } from '../components/ErrorMessage';

const STATUS_BADGE = {
  PENDING: 'bg-gold-soft text-gold-dark border-gold/40',
  CONFIRMED: 'bg-blue-50 text-blue-800 border-blue-200',
  PROCESSING: 'bg-blue-50 text-blue-800 border-blue-200',
  SHIPPED: 'bg-indigo-50 text-indigo-800 border-indigo-200',
  DELIVERED: 'bg-green-50 text-forest border-forest/30',
  CANCELLED: 'bg-red-50 text-crimson border-crimson/30',
};

export function MyOrdersPage() {
  const { user, loading: authLoading } = useAuth();
  const [searchParams] = useSearchParams();
  const newlyPlacedNumber = searchParams.get('placed');

  const {
    data: orders,
    loading,
    error,
    refetch,
  } = useFetch(() => (user ? orderService.getOrders() : Promise.resolve([])), [user?.id]);

  const [busyOrderId, setBusyOrderId] = useState('');
  const [actionErr, setActionErr] = useState('');
  const [actionMsg, setActionMsg] = useState('');

  if (authLoading) return <LoadingSpinner label="Checking session..." />;
  if (!user) return <Navigate to="/login" state={{ from: '/orders' }} replace />;

  const handleCancelOrder = async (order) => {
    if (!window.confirm(`Cancel order ${order.orderNumber} and restore stock?`)) return;
    setActionErr('');
    setActionMsg('');
    setBusyOrderId(order.id);
    try {
      await orderService.cancelOrder(order.id);
      setActionMsg(`Order ${order.orderNumber} has been cancelled.`);
      await refetch();
    } catch (err) {
      setActionErr(err.message || 'Could not cancel order.');
    } finally {
      setBusyOrderId('');
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-12 space-y-8">
      <div className="border-b border-sand pb-5 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-gold-dark">
            Order History
          </p>
          <h1 className="font-serif text-4xl sm:text-5xl font-medium mt-1">My Orders</h1>
        </div>
        <Link to="/shop" className="btn-outline py-2 px-4">
          Continue Shopping
        </Link>
      </div>

      {newlyPlacedNumber && (
        <div className="border border-forest/30 bg-green-50/80 px-5 py-4 text-sm text-forest flex items-center gap-3">
          <CheckCircle2 className="w-5 h-5 shrink-0" />
          <div>
            <p className="font-semibold">
              Order <span className="font-mono">{newlyPlacedNumber}</span> placed successfully!
            </p>
            <p className="text-xs text-forest/90">
              Payment method: Cash on Delivery (COD). All item and customization snapshots are recorded below.
            </p>
          </div>
        </div>
      )}

      {actionMsg && (
        <div className="border border-forest/30 bg-green-50 px-4 py-3 text-xs font-medium text-forest">
          {actionMsg}
        </div>
      )}
      {(error || actionErr) && (
        <ErrorMessage message={actionErr || error} onRetry={error ? refetch : undefined} />
      )}

      {loading ? (
        <LoadingSpinner label="Loading your orders..." />
      ) : !orders || orders.length === 0 ? (
        <div className="border border-sand bg-surface py-16 px-4 text-center space-y-4">
          <Package className="w-10 h-10 text-gold mx-auto" />
          <h2 className="font-serif text-3xl text-charcoal">No orders yet</h2>
          <p className="text-sm text-muted">
            Once you place an order, it will appear here with full delivery and customization snapshots.
          </p>
          <Link to="/shop" className="btn-primary">
            Browse Catalog
          </Link>
        </div>
      ) : (
        <div className="space-y-6">
          {orders.map((order) => {
            const addr = order.shippingAddress;
            const statusClass =
              STATUS_BADGE[order.orderStatus] || 'bg-sand/40 text-charcoal border-sand';

            return (
              <article
                key={order.id}
                className={`bg-surface border p-6 space-y-5 ${
                  newlyPlacedNumber === order.orderNumber ? 'border-forest' : 'border-sand'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-4 border-b border-sand pb-4">
                  <div className="space-y-1">
                    <p className="text-xs font-mono text-charcoal font-semibold">
                      {order.orderNumber}
                    </p>
                    <p className="text-xs text-muted">
                      Placed on {new Date(order.createdAt).toLocaleString()} · Payment:{' '}
                      <strong className="text-charcoal">{order.paymentMethod}</strong> (
                      {order.paymentStatus})
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <span
                      className={`px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider border ${statusClass}`}
                    >
                      {order.orderStatus}
                    </span>
                    <span className="text-base font-semibold tabular-nums">
                      {formatINR(order.totalAmount)}
                    </span>
                  </div>
                </div>

                {/* Order Items */}
                <div className="space-y-3">
                  {(order.items || []).map((item) => {
                    const cust = item.customizationSnapshot;
                    return (
                      <div
                        key={item.id}
                        className="flex flex-wrap items-start gap-4 text-xs border border-sand/60 p-3 bg-ivory/40"
                      >
                        {item.imageUrl && (
                          <img
                            src={item.imageUrl}
                            alt={item.productName}
                            className="w-14 h-16 object-cover border border-sand shrink-0"
                          />
                        )}
                        <div className="flex-1 min-w-0 space-y-1">
                          <p className="font-semibold text-sm text-charcoal">{item.productName}</p>
                          <p className="text-muted font-mono">
                            {item.sku ? `SKU: ${item.sku} · ` : ''}
                            Qty: {item.quantity} × {formatINR(item.unitPrice)}
                            {item.variantName ? ` · ${item.variantName}: ${item.variantValue}` : ''}
                          </p>
                          {cust && (
                            <div className="flex flex-wrap items-start gap-2.5 pt-1">
                              {cust.imageUrl && (
                                <img
                                  src={cust.imageUrl}
                                  alt="Customized upload"
                                  className="w-12 h-12 object-cover border border-sand shrink-0"
                                />
                              )}
                              <div className="text-muted">
                                <p className="text-charcoal font-medium inline-flex items-center gap-1">
                                  <Sparkles className="w-3 h-3 text-gold-dark" /> {cust.frameSize} ·{' '}
                                  {cust.orientation}
                                </p>
                                {cust.customText && <p>Caption: “{cust.customText}”</p>}
                                {cust.instructions && <p>Notes: {cust.instructions}</p>}
                              </div>
                            </div>
                          )}
                        </div>
                        <span className="font-semibold tabular-nums text-sm">
                          {formatINR(item.subtotal)}
                        </span>
                      </div>
                    );
                  })}
                </div>

                {/* Footer: Address Snapshot & Cancel */}
                <div className="flex flex-wrap items-end justify-between gap-4 pt-2 border-t border-sand text-xs">
                  {addr && (
                    <div className="text-muted space-y-0.5">
                      <p className="font-semibold text-charcoal">
                        Deliver to: {addr.fullName} ({addr.phone})
                      </p>
                      <p>
                        {addr.addressLine}, {addr.city}, {addr.state} — {addr.postalCode},{' '}
                        {addr.country}
                      </p>
                      {order.notes && <p className="italic">Note: {order.notes}</p>}
                    </div>
                  )}

                  <div className="flex items-center gap-4 ml-auto">
                    <span className="text-muted tabular-nums">
                      Shipping:{' '}
                      <strong className="text-charcoal">
                        {Number(order.shippingCost) === 0
                          ? 'FREE'
                          : formatINR(order.shippingCost)}
                      </strong>
                    </span>

                    {order.orderStatus === 'PENDING' && (
                      <button
                        type="button"
                        disabled={busyOrderId === order.id}
                        onClick={() => handleCancelOrder(order)}
                        className="text-crimson hover:underline font-semibold inline-flex items-center gap-1"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        {busyOrderId === order.id ? 'Cancelling...' : 'Cancel Order'}
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
