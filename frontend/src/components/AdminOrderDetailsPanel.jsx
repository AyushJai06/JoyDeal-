import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  CreditCard,
  ExternalLink,
  MapPin,
  Package,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  User,
} from 'lucide-react';
import { adminService } from '../services/adminService';
import { formatINR } from '../services/api';
import { LoadingSpinner } from './LoadingSpinner';
import { ErrorMessage } from './ErrorMessage';

export const ORDER_STATUS_BADGE = {
  PENDING: 'bg-gold-soft text-gold-dark border-gold/40',
  CONFIRMED: 'bg-blue-50 text-blue-800 border-blue-200',
  PROCESSING: 'bg-blue-50 text-blue-800 border-blue-200',
  SHIPPED: 'bg-indigo-50 text-indigo-800 border-indigo-200',
  DELIVERED: 'bg-green-50 text-forest border-forest/30',
  CANCELLED: 'bg-red-50 text-crimson border-crimson/30',
};

export const PAYMENT_STATUS_BADGE = {
  PENDING: 'bg-amber-50 text-amber-800 border-amber-200',
  PAID: 'bg-green-50 text-forest border-forest/30',
  FAILED: 'bg-red-50 text-crimson border-crimson/30',
  REFUNDED: 'bg-stone-100 text-charcoal border-sand',
};

export function AdminOrderDetailsPanel({
  orderId,
  initialOrder = null,
  onBack,
  onOrderUpdated,
}) {
  const [order, setOrder] = useState(initialOrder);
  const [loading, setLoading] = useState(!initialOrder);
  const [loadError, setLoadError] = useState('');

  const [selectedOrderStatus, setSelectedOrderStatus] = useState('');
  const [selectedPaymentStatus, setSelectedPaymentStatus] = useState('');
  const [transactionId, setTransactionId] = useState('');

  // Pending confirmation dialog state: { type: 'order' | 'payment', nextStatus, transactionId }
  const [confirmAction, setConfirmAction] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [actionMsg, setActionMsg] = useState('');
  const [actionErr, setActionErr] = useState('');

  const fetchLatestOrder = async () => {
    setLoading(true);
    setLoadError('');
    try {
      const fresh = await adminService.getOrder(orderId);
      setOrder(fresh);
      setSelectedOrderStatus(fresh.allowedOrderTransitions?.[0] || '');
      setSelectedPaymentStatus(fresh.allowedPaymentTransitions?.[0] || '');
    } catch (err) {
      setLoadError(err.message || 'Unable to load order details.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLatestOrder();
  }, [orderId]);

  useEffect(() => {
    if (!confirmAction) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape' && !submitting) {
        setConfirmAction(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [confirmAction, submitting]);

  const handleConfirmMutation = async () => {
    if (!confirmAction || !order) return;
    setSubmitting(true);
    setActionErr('');
    setActionMsg('');
    try {
      let updated;
      if (confirmAction.type === 'order') {
        updated = await adminService.updateOrderStatus(order.id, confirmAction.nextStatus);
        setActionMsg(
          `Order ${updated.orderNumber} status updated to ${updated.orderStatus}.${
            updated.orderStatus === 'CANCELLED' ? ' Reserved inventory was restored once.' : ''
          }`
        );
      } else {
        updated = await adminService.updateOrderPaymentStatus(order.id, {
          paymentStatus: confirmAction.nextStatus,
          transactionId: confirmAction.transactionId || undefined,
        });
        setActionMsg(
          `Payment status for ${updated.orderNumber} updated to ${updated.paymentStatus}.`
        );
        setTransactionId('');
      }
      setOrder(updated);
      setSelectedOrderStatus(updated.allowedOrderTransitions?.[0] || '');
      setSelectedPaymentStatus(updated.allowedPaymentTransitions?.[0] || '');
      setConfirmAction(null);
      if (onOrderUpdated) await onOrderUpdated(updated);
    } catch (err) {
      setActionErr(err.message || 'Failed to update order.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading && !order) {
    return <LoadingSpinner label="Loading order details..." />;
  }

  if (loadError && !order) {
    return (
      <div className="space-y-4">
        <button type="button" onClick={onBack} className="btn-outline py-2 px-4 text-xs inline-flex items-center gap-1.5">
          <ArrowLeft className="w-3.5 h-3.5" /> Back to Orders
        </button>
        <ErrorMessage message={loadError} onRetry={fetchLatestOrder} />
      </div>
    );
  }

  if (!order) return null;

  const addr = order.shippingAddress || {};
  const payments = Array.isArray(order.payments) ? order.payments : [];
  const latestTransactionId = payments.find((p) => p.transactionId)?.transactionId || null;
  const allowedOrderTransitions = order.allowedOrderTransitions || [];
  const allowedPaymentTransitions = order.allowedPaymentTransitions || [];

  return (
    <div className="space-y-6">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-sand pb-4">
        <div className="space-y-1">
          <button
            type="button"
            onClick={onBack}
            className="text-xs font-semibold uppercase tracking-wider text-muted hover:text-charcoal inline-flex items-center gap-1.5"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Back to All Orders
          </button>
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <h2 className="font-serif text-3xl font-medium">
              Order <span className="font-mono text-2xl">{order.orderNumber}</span>
            </h2>
            <span
              className={`px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider border ${
                ORDER_STATUS_BADGE[order.orderStatus] || 'bg-sand/40 text-charcoal border-sand'
              }`}
            >
              {order.orderStatus}
            </span>
            <span
              className={`px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider border ${
                PAYMENT_STATUS_BADGE[order.paymentStatus] || 'bg-sand/40 text-charcoal border-sand'
              }`}
            >
              Payment: {order.paymentStatus}
            </span>
          </div>
          <p className="text-xs text-muted">
            Placed on {new Date(order.createdAt).toLocaleString()} · {order.itemCount ?? 0} total item(s)
          </p>
        </div>

        <button
          type="button"
          onClick={fetchLatestOrder}
          disabled={loading || submitting}
          className="btn-outline py-2 px-3.5 text-xs inline-flex items-center gap-1.5"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
        </button>
      </div>

      {actionMsg && (
        <div className="border border-forest/30 bg-green-50 px-4 py-3 text-xs font-medium text-forest flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{actionMsg}</span>
        </div>
      )}
      {actionErr && <ErrorMessage message={actionErr} />}

      {/* Centered Confirmation Modal Dialog */}
      {confirmAction && (
        <div
          className="fixed inset-0 z-50 bg-charcoal/55 flex items-center justify-center p-4"
          onClick={() => {
            if (!submitting) setConfirmAction(null);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
            className="max-w-md w-full bg-surface border border-sand shadow-xl p-6 space-y-4"
          >
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-gold-dark shrink-0 mt-0.5" />
              <div className="space-y-1.5 text-xs">
                <p className="font-semibold text-base font-serif text-charcoal">
                  {confirmAction.type === 'order'
                    ? `Confirm Order Status: ${order.orderStatus} → ${confirmAction.nextStatus}`
                    : `Confirm Payment Status: ${order.paymentStatus} → ${confirmAction.nextStatus}`}
                </p>
                <p className="text-muted leading-relaxed">
                  {confirmAction.type === 'order' && confirmAction.nextStatus === 'CANCELLED'
                    ? 'Cancelling this order will restore reserved product & variant inventory once and cannot be reversed.'
                    : confirmAction.type === 'payment' && confirmAction.nextStatus === 'PAID'
                      ? 'Confirm that Cash on Delivery (COD) payment has actually been collected before marking PAID.'
                      : 'This update will be recorded immediately in PostgreSQL.'}
                </p>
                {confirmAction.type === 'payment' && confirmAction.transactionId && (
                  <p className="font-mono text-[11px] text-charcoal pt-1">
                    Reference: {confirmAction.transactionId}
                  </p>
                )}
              </div>
            </div>
            <div className="flex flex-wrap justify-end gap-2.5 pt-2 border-t border-sand">
              <button
                type="button"
                disabled={submitting}
                onClick={() => setConfirmAction(null)}
                className="btn-outline py-2 px-4 text-xs"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={handleConfirmMutation}
                className="btn-primary py-2 px-5 text-xs"
              >
                {submitting ? 'Updating...' : 'Confirm Change'}
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="grid lg:grid-cols-3 gap-6 items-start">
        {/* Left 2 Columns: Items + Customer & Delivery Snapshots */}
        <div className="lg:col-span-2 space-y-6">
          {/* Customer & Shipping Snapshot Cards */}
          <div className="grid sm:grid-cols-2 gap-4">
            <section className="bg-surface border border-sand p-5 space-y-2 text-xs">
              <h3 className="font-serif text-xl flex items-center gap-2 border-b border-sand pb-2">
                <User className="w-4 h-4 text-gold" /> Customer Information
              </h3>
              <p className="font-semibold text-charcoal text-sm">
                {order.customer?.name || addr.fullName || 'Customer'}
              </p>
              <p className="text-muted">{order.customer?.email || 'No email recorded'}</p>
              <p className="text-muted">
                Phone:{' '}
                <span className="text-charcoal font-medium">
                  {order.customer?.phone || addr.phone || 'Not provided'}
                </span>
              </p>
            </section>

            <section className="bg-surface border border-sand p-5 space-y-2 text-xs">
              <h3 className="font-serif text-xl flex items-center gap-2 border-b border-sand pb-2">
                <MapPin className="w-4 h-4 text-gold" /> Delivery Address (Snapshot)
              </h3>
              <p className="font-semibold text-charcoal text-sm">
                {addr.fullName || 'Recipient'} {addr.phone ? `(${addr.phone})` : ''}
              </p>
              <p className="text-muted">{addr.addressLine || '—'}</p>
              <p className="text-muted">
                {[addr.city, addr.state].filter(Boolean).join(', ')}
                {addr.postalCode ? ` — ${addr.postalCode}` : ''}
              </p>
              <p className="text-muted">{addr.country || 'India'}</p>
              {order.notes && (
                <p className="pt-1 italic text-charcoal/80 border-t border-sand/60">
                  Delivery note: {order.notes}
                </p>
              )}
            </section>
          </div>

          {/* Order Items & Immutable Snapshots */}
          <section className="bg-surface border border-sand p-5 space-y-4">
            <h3 className="font-serif text-2xl flex items-center gap-2 border-b border-sand pb-2">
              <Package className="w-4 h-4 text-gold" /> Order Items (Immutable Snapshots)
            </h3>

            <div className="space-y-3">
              {(order.items || []).map((item) => {
                const cust = item.customizationSnapshot;
                return (
                  <div
                    key={item.id}
                    className="border border-sand/80 bg-ivory/40 p-4 flex flex-wrap items-start gap-4 text-xs"
                  >
                    {item.imageUrl ? (
                      <img
                        src={item.imageUrl}
                        alt={item.productName}
                        className="w-16 h-20 object-cover border border-sand shrink-0"
                      />
                    ) : (
                      <div className="w-16 h-20 bg-sand/40 border border-sand flex items-center justify-center text-[10px] text-muted shrink-0">
                        No Img
                      </div>
                    )}

                    <div className="flex-1 min-w-0 space-y-1.5">
                      <p className="font-serif text-lg font-medium text-charcoal leading-tight">
                        {item.productName}
                      </p>
                      <p className="text-muted font-mono">
                        {item.sku ? `SKU: ${item.sku}` : 'SKU: —'}
                        {item.variantName ? ` · ${item.variantName}: ${item.variantValue}` : ''}
                      </p>
                      <p className="text-muted tabular-nums">
                        Qty: <strong className="text-charcoal">{item.quantity}</strong> ×{' '}
                        {formatINR(item.unitPrice)}
                      </p>

                      {cust && (
                        <div className="mt-2 border border-gold/40 bg-gold-soft/35 p-3 flex flex-wrap items-start gap-3">
                          {cust.imageUrl && (
                            <a
                              href={cust.imageUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="shrink-0 group relative block"
                              title="Open full uploaded customization photo"
                            >
                              <img
                                src={cust.imageUrl}
                                alt="Customer uploaded photo"
                                className="w-14 h-14 object-cover border border-sand"
                              />
                            </a>
                          )}
                          <div className="space-y-0.5 text-muted">
                            <p className="font-semibold text-charcoal inline-flex items-center gap-1">
                              <Sparkles className="w-3.5 h-3.5 text-gold-dark" /> Customized Specifications
                            </p>
                            <p>
                              Frame: <strong className="text-charcoal">{cust.frameSize}</strong> ·
                              Orientation: <strong className="text-charcoal">{cust.orientation}</strong>
                            </p>
                            {cust.customText && <p>Caption: “{cust.customText}”</p>}
                            {cust.instructions && <p>Instructions: {cust.instructions}</p>}
                            {cust.imageUrl && (
                              <a
                                href={cust.imageUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 text-gold-dark hover:underline font-medium pt-0.5"
                              >
                                Open uploaded photo <ExternalLink className="w-3 h-3" />
                              </a>
                            )}
                          </div>
                        </div>
                      )}
                    </div>

                    <div className="text-right font-semibold text-sm tabular-nums shrink-0">
                      {formatINR(item.subtotal)}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Financial Summary */}
            <div className="border-t border-sand pt-4 space-y-1.5 text-xs max-w-xs ml-auto">
              <div className="flex justify-between">
                <span className="text-muted">Subtotal</span>
                <span className="font-medium tabular-nums">{formatINR(order.subtotal)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted">Shipping</span>
                <span className="font-medium tabular-nums">
                  {Number(order.shippingCost) === 0 ? 'FREE' : formatINR(order.shippingCost)}
                </span>
              </div>
              {Number(order.discount) > 0 && (
                <div className="flex justify-between text-forest">
                  <span>Discount</span>
                  <span className="tabular-nums">−{formatINR(order.discount)}</span>
                </div>
              )}
              <div className="flex justify-between border-t border-sand pt-2 text-sm font-semibold">
                <span>Final Total</span>
                <span className="tabular-nums">{formatINR(order.totalAmount)}</span>
              </div>
            </div>
          </section>
        </div>

        {/* Right Column: Order Status Workflow & COD Payment Management */}
        <div className="space-y-6">
          {/* Order Status Transition Panel */}
          <section className="bg-surface border border-sand p-5 space-y-4">
            <h3 className="font-serif text-2xl flex items-center gap-2 border-b border-sand pb-2">
              <ShieldCheck className="w-4 h-4 text-gold" /> Order Status
            </h3>
            <p className="text-xs text-muted">
              Current status:{' '}
              <strong className="text-charcoal">{order.orderStatus}</strong>
            </p>

            {allowedOrderTransitions.length === 0 ? (
              <p className="text-xs bg-ivory border border-sand p-3 text-muted">
                <strong>{order.orderStatus}</strong> is a terminal order state; no further status changes are permitted.
              </p>
            ) : (
              <div className="space-y-3">
                <div>
                  <label htmlFor="admin-order-status-select" className="field-label">
                    Next Status Transition
                  </label>
                  <select
                    id="admin-order-status-select"
                    value={selectedOrderStatus}
                    disabled={submitting}
                    onChange={(e) => setSelectedOrderStatus(e.target.value)}
                    className="input-field text-xs"
                  >
                    {allowedOrderTransitions.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>

                <button
                  type="button"
                  disabled={submitting || !selectedOrderStatus}
                  onClick={() => {
                    setActionErr('');
                    setActionMsg('');
                    setConfirmAction({ type: 'order', nextStatus: selectedOrderStatus });
                  }}
                  className="btn-primary w-full py-2.5 text-xs"
                >
                  Update Order Status
                </button>
              </div>
            )}
          </section>

          {/* Payment Information & COD Settlement */}
          <section className="bg-surface border border-sand p-5 space-y-4 text-xs">
            <h3 className="font-serif text-2xl flex items-center gap-2 border-b border-sand pb-2">
              <CreditCard className="w-4 h-4 text-gold" /> Payment &amp; Settlement
            </h3>

            <div className="space-y-1">
              <p>
                Method: <strong className="text-charcoal">{order.paymentMethod}</strong>
                {order.paymentMethod !== 'COD' && (
                  <span className="ml-2 text-[10px] uppercase tracking-wider text-muted border border-sand px-1.5 py-0.5">
                    Coming Soon / Disabled
                  </span>
                )}
              </p>
              <p>
                Status: <strong className="text-charcoal">{order.paymentStatus}</strong>
              </p>
              <p>
                Reference ID:{' '}
                <span className="font-mono text-charcoal">
                  {latestTransactionId || 'Not assigned'}
                </span>
              </p>
            </div>

            {allowedPaymentTransitions.length === 0 ? (
              <p className="bg-ivory border border-sand p-3 text-muted">
                {order.orderStatus === 'CANCELLED' && order.paymentStatus === 'PENDING'
                  ? 'Unpaid cancelled orders cannot be marked as paid.'
                  : order.paymentMethod !== 'COD'
                    ? 'Manual payment settlement is disabled for non-COD methods until gateway integration.'
                    : `Payment status (${order.paymentStatus}) has no further transitions.`}
              </p>
            ) : (
              <div className="space-y-3 border-t border-sand pt-3">
                <div>
                  <label htmlFor="admin-payment-status-select" className="field-label">
                    Update COD Payment Status
                  </label>
                  <select
                    id="admin-payment-status-select"
                    value={selectedPaymentStatus}
                    disabled={submitting}
                    onChange={(e) => setSelectedPaymentStatus(e.target.value)}
                    className="input-field text-xs"
                  >
                    {allowedPaymentTransitions.map((ps) => (
                      <option key={ps} value={ps}>
                        {ps === 'PAID' ? 'PAID (COD Collected)' : ps}
                      </option>
                    ))}
                  </select>
                </div>

                {selectedPaymentStatus === 'PAID' && (
                  <div>
                    <label htmlFor="admin-payment-ref" className="field-label">
                      Receipt / Reference ID (optional)
                    </label>
                    <input
                      id="admin-payment-ref"
                      type="text"
                      maxLength={100}
                      placeholder="e.g., COD-RCPT-1042"
                      disabled={submitting}
                      value={transactionId}
                      onChange={(e) => setTransactionId(e.target.value)}
                      className="input-field text-xs font-mono"
                    />
                  </div>
                )}

                <button
                  type="button"
                  disabled={submitting || !selectedPaymentStatus}
                  onClick={() => {
                    setActionErr('');
                    setActionMsg('');
                    setConfirmAction({
                      type: 'payment',
                      nextStatus: selectedPaymentStatus,
                      transactionId: transactionId.trim(),
                    });
                  }}
                  className="btn-outline w-full py-2.5 text-xs border-charcoal text-charcoal hover:bg-charcoal hover:text-white"
                >
                  Update Payment Status
                </button>
              </div>
            )}

            {/* Payment History */}
            <div className="border-t border-sand pt-3 space-y-2">
              <p className="font-semibold uppercase tracking-wider text-[10px] text-muted">
                Payment History ({payments.length})
              </p>
              {payments.length === 0 ? (
                <p className="text-muted">No payment log entries recorded.</p>
              ) : (
                <ul className="space-y-2">
                  {payments.map((pay) => (
                    <li
                      key={pay.id}
                      className="border border-sand/70 bg-ivory/60 p-2.5 flex items-center justify-between gap-2"
                    >
                      <div>
                        <p className="font-medium text-charcoal">
                          {pay.paymentMethod} · {pay.status}
                        </p>
                        {pay.transactionId && (
                          <p className="font-mono text-[11px] text-muted">{pay.transactionId}</p>
                        )}
                        <p className="text-[11px] text-muted">
                          {new Date(pay.createdAt).toLocaleString()}
                        </p>
                      </div>
                      <span className="font-semibold tabular-nums">{formatINR(pay.amount)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
