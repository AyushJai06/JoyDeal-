import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import {
  CheckCircle2,
  Clock,
  CreditCard,
  Loader2,
  Lock,
  MapPin,
  RefreshCw,
  Truck,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { userService } from '../services/userService';
import { orderService } from '../services/orderService';
import { paymentService } from '../services/paymentService';
import { formatINR } from '../services/api';
import { computeDeliveryCharge, roundCurrency } from '../utils/shipping';
import { LoadingSpinner } from '../components/LoadingSpinner';
import { ErrorMessage } from '../components/ErrorMessage';
import { AddressForm } from '../components/AddressForm';

const EMPTY_ADDRESS = {
  fullName: '',
  phone: '',
  addressLine: '',
  city: '',
  state: '',
  postalCode: '',
  country: 'India',
  isDefault: true,
};

function createIdempotencyKey() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `jd-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

function getCheckoutStorageKey(userId) {
  return `joydeal_checkout_idem_${userId}`;
}

export function CheckoutPage() {
  const { user, loading: authLoading } = useAuth();
  const { cart, loading: cartLoading, refreshCart } = useCart();
  const navigate = useNavigate();

  const [addresses, setAddresses] = useState([]);
  const [selectedAddressId, setSelectedAddressId] = useState('new');
  const [newAddress, setNewAddress] = useState(EMPTY_ADDRESS);
  const [paymentInfo, setPaymentInfo] = useState(null);
  const [paymentMethod, setPaymentMethod] = useState('COD');
  const [notes, setNotes] = useState('');

  const [initLoading, setInitLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [pendingNotice, setPendingNotice] = useState('');
  const [idempotencyKey, setIdempotencyKey] = useState('');
  const submittingRef = useRef(false);

  const items = cart?.items || [];
  const cartSignature = useMemo(
    () =>
      items
        .map((item) => `${item.id}:${item.quantity}:${item.variantId || ''}:${item.customization?.id || ''}`)
        .join('|'),
    [items]
  );

  useEffect(() => {
    if (!user?.id || !cartSignature) return;
    const storageKey = getCheckoutStorageKey(user.id);
    try {
      const raw = sessionStorage.getItem(storageKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.signature === cartSignature && typeof parsed.key === 'string' && parsed.key) {
          setIdempotencyKey(parsed.key);
          return;
        }
      }
      const freshKey = createIdempotencyKey();
      sessionStorage.setItem(storageKey, JSON.stringify({ key: freshKey, signature: cartSignature }));
      setIdempotencyKey(freshKey);
      setPendingNotice('');
    } catch {
      setIdempotencyKey((prev) => prev || createIdempotencyKey());
    }
  }, [user?.id, cartSignature]);

  useEffect(() => {
    if (!user) return;
    let mounted = true;

    async function loadCheckoutData() {
      setInitLoading(true);
      try {
        const [addrs, pmInfo] = await Promise.all([
          userService.getAddresses(),
          paymentService.getMethods(),
        ]);
        if (!mounted) return;
        setAddresses(addrs || []);
        if (addrs && addrs.length > 0) {
          const def = addrs.find((a) => a.isDefault) || addrs[0];
          setSelectedAddressId(def.id);
        } else {
          setSelectedAddressId('new');
          setNewAddress((prev) => ({
            ...prev,
            fullName: user.name || '',
            phone: user.phone || '',
          }));
        }
        setPaymentInfo(pmInfo);
      } catch (err) {
        if (mounted) setError(err.message || 'Unable to load checkout details.');
      } finally {
        if (mounted) setInitLoading(false);
      }
    }

    loadCheckoutData();
    return () => {
      mounted = false;
    };
  }, [user]);

  if (authLoading || (user && (cartLoading || initLoading))) {
    return <LoadingSpinner label="Preparing checkout..." />;
  }

  if (!user) {
    return <Navigate to="/login" state={{ from: '/checkout' }} replace />;
  }

  if (items.length === 0) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-20 text-center space-y-5">
        <h1 className="font-serif text-4xl sm:text-5xl font-medium">Checkout</h1>
        <p className="text-sm text-muted">
          Your shopping cart is empty. Add items before checking out.
        </p>
        <Link to="/shop" className="btn-primary">
          Browse Catalog
        </Link>
      </div>
    );
  }

  const handlePlaceOrder = async (e) => {
    if (e && typeof e.preventDefault === 'function') {
      e.preventDefault();
    }
    if (submittingRef.current) return;

    setError('');
    if (cart?.hasStockIssues) {
      setError('Some items in your cart are unavailable or exceed available stock. Please update your cart first.');
      return;
    }

    let activeKey = idempotencyKey;
    if (!activeKey) {
      activeKey = createIdempotencyKey();
      setIdempotencyKey(activeKey);
      try {
        sessionStorage.setItem(
          getCheckoutStorageKey(user.id),
          JSON.stringify({ key: activeKey, signature: cartSignature })
        );
      } catch {
        // Ignore storage access restrictions
      }
    }

    submittingRef.current = true;
    setSubmitting(true);
    try {
      const payload = {
        paymentMethod,
        notes: notes.trim() || undefined,
        ...(selectedAddressId !== 'new'
          ? { addressId: selectedAddressId }
          : { address: newAddress }),
      };
      const order = await orderService.placeOrder(payload, { idempotencyKey: activeKey });
      try {
        sessionStorage.removeItem(getCheckoutStorageKey(user.id));
      } catch {
        // Ignore storage access restrictions
      }
      setPendingNotice('');
      await refreshCart();
      navigate(`/orders?placed=${encodeURIComponent(order.orderNumber)}`);
    } catch (err) {
      if (err?.isTimeout) {
        setError('');
        setPendingNotice('Your order is being processed. Please check My Orders before trying again.');
      } else {
        setPendingNotice('');
        setError(err.message || 'Order placement failed.');
      }
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  const methods = paymentInfo?.methods || [
    {
      code: 'COD',
      name: 'Cash on Delivery',
      enabled: true,
      description: 'Pay in cash or UPI upon delivery (₹49 below ₹699 · FREE at ₹699+).',
    },
    {
      code: 'ONLINE',
      name: 'Online Payment',
      enabled: false,
      status: 'COMING_SOON',
      description: '₹49 on ₹499 or below · FREE above ₹499 (coming soon).',
    },
  ];
  const methodShipping = cart?.shippingByMethod?.[paymentMethod];
  const checkoutDeliveryCharge =
    methodShipping?.shippingCost ??
    (paymentMethod === 'COD'
      ? cart?.shippingCost ?? computeDeliveryCharge(cart?.subtotal, paymentMethod)
      : computeDeliveryCharge(cart?.subtotal, paymentMethod));
  const checkoutTotal =
    methodShipping?.estimatedTotal ??
    roundCurrency(Number(cart?.subtotal || 0) + Number(checkoutDeliveryCharge || 0));

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-8">
      <div className="border-b border-sand pb-5">
        <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-gold-dark">
          Secure Checkout
        </p>
        <h1 className="font-serif text-4xl sm:text-5xl font-medium mt-1">
          Delivery &amp; Payment
        </h1>
      </div>

      {error && <ErrorMessage message={error} />}

      {pendingNotice && (
        <div
          role="status"
          className="border border-gold bg-gold-soft/45 p-5 space-y-3 text-sm"
        >
          <div className="flex items-start gap-3">
            <Clock className="w-5 h-5 text-gold-dark shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="font-semibold text-charcoal">{pendingNotice}</p>
              <p className="text-xs text-muted">
                Please verify your recent orders before placing another request. Retrying below uses the same checkout request reference to prevent duplicate orders.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2.5 pl-8">
            <Link to="/orders" className="btn-primary text-xs px-4 py-2">
              Check My Orders
            </Link>
            <button
              type="button"
              disabled={submitting}
              onClick={() => handlePlaceOrder()}
              className="btn-outline text-xs px-4 py-2 inline-flex items-center gap-1.5"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              {submitting ? 'Checking Status...' : 'Retry Safely'}
            </button>
          </div>
        </div>
      )}

      <form onSubmit={handlePlaceOrder} className="grid lg:grid-cols-3 gap-8 items-start">
        <div className="lg:col-span-2 space-y-6">
          {/* Delivery Address */}
          <section className="bg-surface border border-sand p-6 space-y-4">
            <h2 className="font-serif text-2xl flex items-center gap-2">
              <MapPin className="w-5 h-5 text-gold" /> Delivery Address
            </h2>

            {addresses.length > 0 && (
              <div className="space-y-2.5">
                {addresses.map((addr) => (
                  <label
                    key={addr.id}
                    className={`block border p-4 cursor-pointer transition-colors ${
                      selectedAddressId === addr.id
                        ? 'border-charcoal bg-ivory/70'
                        : 'border-sand hover:border-charcoal/50'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <input
                        type="radio"
                        name="addressChoice"
                        checked={selectedAddressId === addr.id}
                        onChange={() => setSelectedAddressId(addr.id)}
                        className="mt-1 accent-charcoal"
                      />
                      <div className="text-xs space-y-0.5">
                        <p className="font-semibold text-charcoal">
                          {addr.fullName} · {addr.phone}{' '}
                          {addr.isDefault && (
                            <span className="ml-2 text-[10px] uppercase tracking-wider text-gold-dark">
                              (Default)
                            </span>
                          )}
                        </p>
                        <p className="text-muted">
                          {addr.addressLine}, {addr.city}, {addr.state} — {addr.postalCode},{' '}
                          {addr.country}
                        </p>
                      </div>
                    </div>
                  </label>
                ))}

                <label
                  className={`block border p-4 cursor-pointer transition-colors ${
                    selectedAddressId === 'new'
                      ? 'border-charcoal bg-ivory/70'
                      : 'border-sand hover:border-charcoal/50'
                  }`}
                >
                  <div className="flex items-center gap-3 text-xs font-semibold text-charcoal">
                    <input
                      type="radio"
                      name="addressChoice"
                      checked={selectedAddressId === 'new'}
                      onChange={() => setSelectedAddressId('new')}
                      className="accent-charcoal"
                    />
                    Deliver to a new address
                  </div>
                </label>
              </div>
            )}

            {selectedAddressId === 'new' && (
              <div className="pt-2">
                <AddressForm
                  value={newAddress}
                  onChange={setNewAddress}
                  disabled={submitting}
                />
              </div>
            )}
          </section>

          {/* Payment Method */}
          <section className="bg-surface border border-sand p-6 space-y-4">
            <h2 className="font-serif text-2xl flex items-center gap-2">
              <CreditCard className="w-5 h-5 text-gold" /> Payment Method
            </h2>

            <div className="space-y-2.5">
              {methods.map((m) => (
                <label
                  key={m.code}
                  className={`block border p-4 transition-colors ${
                    !m.enabled
                      ? 'border-sand bg-ivory/40 opacity-65 cursor-not-allowed'
                      : paymentMethod === m.code
                        ? 'border-charcoal bg-ivory/70 cursor-pointer'
                        : 'border-sand cursor-pointer'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <input
                      type="radio"
                      name="paymentMethod"
                      disabled={!m.enabled || submitting}
                      checked={paymentMethod === m.code}
                      onChange={() => setPaymentMethod(m.code)}
                      className="mt-1 accent-charcoal"
                    />
                    <div className="text-xs space-y-0.5 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-charcoal">{m.name}</span>
                        {m.enabled ? (
                          <span className="text-[10px] font-semibold uppercase tracking-wider text-forest inline-flex items-center gap-1">
                            <CheckCircle2 className="w-3 h-3" /> Available
                          </span>
                        ) : (
                          <span className="text-[10px] font-semibold uppercase tracking-wider text-muted border border-sand px-2 py-0.5">
                            Coming Soon
                          </span>
                        )}
                      </div>
                      {m.description && <p className="text-muted">{m.description}</p>}
                    </div>
                  </div>
                </label>
              ))}
            </div>

            <div>
              <label className="field-label">Order Delivery Notes (optional)</label>
              <textarea
                rows={2}
                maxLength={500}
                disabled={submitting}
                placeholder="Preferred delivery window or gate instructions..."
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="input-field text-xs"
              />
            </div>
          </section>
        </div>

        {/* Summary */}
        <aside className="bg-surface border border-sand p-6 space-y-5 lg:sticky lg:top-24">
          <h2 className="font-serif text-3xl font-medium border-b border-sand pb-3">
            Order Review
          </h2>

          <ul className="divide-y divide-sand/70 max-h-80 overflow-y-auto text-xs space-y-2">
            {items.map((item) => (
              <li key={item.id} className="pt-2 first:pt-0 flex justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-medium text-charcoal truncate">
                    {item.product?.name} × {item.quantity}
                  </p>
                  {item.variant && (
                    <p className="text-muted">
                      {item.variant.name}: {item.variant.value}
                    </p>
                  )}
                  {item.customization && (
                    <p className="text-gold-dark">
                      Custom: {item.customization.frameSize} ({item.customization.orientation})
                    </p>
                  )}
                </div>
                <span className="font-semibold tabular-nums shrink-0">
                  {formatINR(item.lineSubtotal)}
                </span>
              </li>
            ))}
          </ul>

          <div className="border-t border-sand pt-3 space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-muted">Subtotal</span>
              <span className="font-semibold tabular-nums">{formatINR(cart.subtotal)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted inline-flex items-center gap-1">
                <Truck className="w-3.5 h-3.5" /> Delivery ({paymentMethod === 'ONLINE' ? 'Prepaid' : 'COD'})
              </span>
              <span className="font-semibold tabular-nums">
                {checkoutDeliveryCharge === 0 ? (
                  <span className="text-forest">FREE</span>
                ) : (
                  formatINR(checkoutDeliveryCharge)
                )}
              </span>
            </div>
            <div className="text-[11px] text-muted border border-sand/80 bg-ivory/60 px-3 py-2 space-y-0.5">
              <p>Prepaid: ₹49 up to ₹499 · FREE above ₹499</p>
              <p>COD: ₹49 below ₹699 · FREE at ₹699 or above</p>
            </div>
            <div className="border-t border-sand pt-3 flex justify-between text-base font-semibold">
              <span>Total Payable ({paymentMethod})</span>
              <span className="tabular-nums">{formatINR(checkoutTotal)}</span>
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting || cart?.hasStockIssues}
            className="btn-primary w-full py-3.5"
          >
            {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Lock className="w-4 h-4" />}
            {submitting
              ? 'Placing Order...'
              : pendingNotice
                ? 'Retry Order Safely (Cash on Delivery)'
                : 'Place Order (Cash on Delivery)'}
          </button>

          <Link to="/cart" className="btn-outline w-full">
            Edit Cart
          </Link>
        </aside>
      </form>
    </div>
  );
}
