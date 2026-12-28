import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  Minus,
  Plus,
  ShoppingBag,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { formatINR } from '../services/api';
import { optimizeCloudinaryUrl } from '../utils/cloudinaryImage';
import {
  computeDeliveryCharge,
  computeFreeDeliveryRemaining,
  roundCurrency,
} from '../utils/shipping';
import { LoadingSpinner } from '../components/LoadingSpinner';
import { ErrorMessage } from '../components/ErrorMessage';

export function CartPage() {
  const { user, loading: authLoading } = useAuth();
  const { cart, loading, error, refreshCart, updateItem, removeItem, clearCart } = useCart();
  const [busyId, setBusyId] = useState('');
  const [actionErr, setActionErr] = useState('');

  if (authLoading || (user && loading && !cart?.id)) {
    return <LoadingSpinner label="Loading your shopping cart..." />;
  }

  if (!user) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-20 text-center space-y-5">
        <ShoppingBag className="w-10 h-10 text-gold mx-auto" />
        <h1 className="font-serif text-4xl sm:text-5xl font-medium">Shopping Cart</h1>
        <p className="text-sm text-muted">
          Sign in to view your saved frames, customizations, and delivery checkout options.
        </p>
        <div className="flex flex-wrap justify-center gap-3 pt-2">
          <Link to="/login" state={{ from: '/cart' }} className="btn-primary">
            Sign In to Continue
          </Link>
          <Link to="/shop" className="btn-outline">
            Browse Catalog
          </Link>
        </div>
      </div>
    );
  }

  const items = cart?.items || [];
  const subtotal = Number(cart?.subtotal || 0);
  const codSummary = cart?.shippingByMethod?.COD;
  const deliveryCharge =
    codSummary?.shippingCost ??
    cart?.shippingCost ??
    computeDeliveryCharge(subtotal, 'COD');
  const codFreeRemaining =
    codSummary?.freeShippingRemaining ??
    cart?.freeShippingRemaining ??
    computeFreeDeliveryRemaining(subtotal, 'COD');
  const estimatedTotal =
    codSummary?.estimatedTotal ??
    cart?.estimatedTotal ??
    roundCurrency(subtotal + deliveryCharge);

  const handleQtyChange = async (item, nextQty) => {
    setActionErr('');
    setBusyId(item.id);
    try {
      await updateItem(item.id, { quantity: nextQty });
    } catch (err) {
      setActionErr(err.message || 'Unable to update quantity.');
    } finally {
      setBusyId('');
    }
  };

  const handleRemove = async (itemId) => {
    setActionErr('');
    setBusyId(itemId);
    try {
      await removeItem(itemId);
    } catch (err) {
      setActionErr(err.message || 'Unable to remove item.');
    } finally {
      setBusyId('');
    }
  };

  const handleClear = async () => {
    if (!window.confirm('Clear all items from your shopping cart?')) return;
    setActionErr('');
    setBusyId('clear');
    try {
      await clearCart();
    } catch (err) {
      setActionErr(err.message || 'Unable to clear cart.');
    } finally {
      setBusyId('');
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-8">
      <div className="border-b border-sand pb-5 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-gold-dark">
            Joydeal Studio Bag
          </p>
          <h1 className="font-serif text-4xl sm:text-5xl font-medium mt-1">
            Shopping Cart ({cart?.itemCount || 0})
          </h1>
        </div>
        {items.length > 0 && (
          <button
            type="button"
            disabled={busyId === 'clear'}
            onClick={handleClear}
            className="text-xs font-semibold uppercase tracking-wider text-crimson hover:underline inline-flex items-center gap-1.5"
          >
            <Trash2 className="w-3.5 h-3.5" /> Clear Cart
          </button>
        )}
      </div>

      {(error || actionErr) && (
        <ErrorMessage message={actionErr || error} onRetry={error ? refreshCart : undefined} />
      )}

      {items.length === 0 ? (
        <div className="border border-sand bg-surface py-16 px-4 text-center space-y-4">
          <ShoppingBag className="w-10 h-10 text-gold mx-auto" />
          <h2 className="font-serif text-3xl text-charcoal">Your cart is empty</h2>
          <p className="text-sm text-muted max-w-md mx-auto">
            Explore our customized frames, motivational prints, postcards, wallpapers, and banners.
          </p>
          <Link to="/shop" className="btn-primary">
            Explore Shop
          </Link>
        </div>
      ) : (
        <div className="grid lg:grid-cols-3 gap-8 items-start">
          <div className="lg:col-span-2 space-y-4">
            {items.map((item) => {
              const isBusy = busyId === item.id || busyId === 'clear';
              const maxAllowedQty = item.maxLineQuantity ?? item.availableStock;
              return (
                <article
                  key={item.id}
                  className="bg-surface border border-sand p-4 sm:p-5 flex flex-col sm:flex-row gap-4"
                >
                  <Link
                    to={`/products/${item.product?.slug || item.productId}`}
                    className="w-24 h-32 bg-sand/40 overflow-hidden shrink-0 border border-sand"
                  >
                    {item.product?.primaryImageUrl ? (
                      <img
                        src={optimizeCloudinaryUrl(item.product.primaryImageUrl, {
                          width: 240,
                          height: 320,
                          crop: 'fill',
                          gravity: 'auto',
                        })}
                        alt={item.product.primaryImageAlt || item.product.name}
                        loading="lazy"
                        decoding="async"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-[10px] uppercase text-muted">
                        No Image
                      </div>
                    )}
                  </Link>

                  <div className="flex-1 min-w-0 space-y-2">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <Link
                          to={`/products/${item.product?.slug || item.productId}`}
                          className="font-serif text-2xl font-medium hover:text-gold-dark"
                        >
                          {item.product?.name || 'Product'}
                        </Link>
                        <p className="text-[11px] font-mono text-muted">
                          SKU: {item.product?.sku}
                          {item.variant ? ` · ${item.variant.name}: ${item.variant.value}` : ''}
                        </p>
                      </div>
                      <p className="text-base font-semibold tabular-nums">
                        {formatINR(item.lineSubtotal)}
                      </p>
                    </div>

                    <p className="text-xs text-muted tabular-nums">
                      Unit price: {formatINR(item.unitPrice)}
                    </p>

                    {item.customization && (
                      <div className="border border-gold/30 bg-gold-soft/35 p-3 text-xs space-y-1.5">
                        <p className="font-semibold text-charcoal inline-flex items-center gap-1.5">
                          <Sparkles className="w-3.5 h-3.5 text-gold-dark" /> Custom Frame Specifications
                        </p>
                        <div className="flex flex-wrap gap-3 items-start">
                          {item.customization.imageUrl && (
                            <img
                              src={optimizeCloudinaryUrl(item.customization.imageUrl, {
                                width: 160,
                                height: 160,
                                crop: 'fill',
                                gravity: 'auto',
                              })}
                              alt="Uploaded customer frame photo"
                              loading="lazy"
                              decoding="async"
                              className="w-14 h-14 object-cover border border-sand shrink-0"
                            />
                          )}
                          <div className="space-y-0.5 text-muted">
                            <p>
                              Size: <strong className="text-charcoal">{item.customization.frameSize}</strong> ·
                              Orientation: <strong className="text-charcoal">{item.customization.orientation}</strong>
                            </p>
                            {item.customization.customText && (
                              <p>Caption: “{item.customization.customText}”</p>
                            )}
                            {item.customization.instructions && (
                              <p>Notes: {item.customization.instructions}</p>
                            )}
                          </div>
                        </div>
                      </div>
                    )}

                    {!item.isAvailable && (
                      <p className="text-xs text-crimson font-medium inline-flex items-center gap-1.5">
                        <AlertTriangle className="w-3.5 h-3.5" /> {item.stockIssue}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                      <div className="flex items-center border border-sand">
                        <button
                          type="button"
                          disabled={isBusy || item.quantity <= 1}
                          onClick={() => handleQtyChange(item, item.quantity - 1)}
                          className="p-2 text-charcoal hover:bg-ivory disabled:opacity-40"
                          aria-label="Decrease quantity"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <span className="px-3 text-xs font-semibold tabular-nums">
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          disabled={isBusy || item.quantity >= maxAllowedQty}
                          onClick={() => handleQtyChange(item, item.quantity + 1)}
                          className="p-2 text-charcoal hover:bg-ivory disabled:opacity-40"
                          aria-label="Increase quantity"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleRemove(item.id)}
                        className="text-xs text-crimson hover:underline inline-flex items-center gap-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" /> Remove
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>

          <aside className="bg-surface border border-sand p-6 space-y-5 lg:sticky lg:top-24">
            <h2 className="font-serif text-3xl font-medium border-b border-sand pb-3">
              Order Summary
            </h2>

            <div className="space-y-2.5 text-sm">
              <div className="flex justify-between">
                <span className="text-muted">Subtotal ({cart.itemCount} items)</span>
                <span className="font-semibold tabular-nums">{formatINR(subtotal)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted">Delivery (COD)</span>
                <span className="font-semibold tabular-nums">
                  {deliveryCharge === 0 ? (
                    <span className="text-forest">FREE</span>
                  ) : (
                    formatINR(deliveryCharge)
                  )}
                </span>
              </div>
              {codFreeRemaining > 0 && (
                <p className="text-xs text-gold-dark bg-gold-soft/50 px-3 py-2 leading-relaxed">
                  Add {formatINR(codFreeRemaining)} more to unlock free COD delivery (₹699+). Prepaid orders above ₹499 ship FREE.
                </p>
              )}
              <div className="text-[11px] text-muted border border-sand/80 bg-ivory/60 px-3 py-2 space-y-0.5">
                <p>Prepaid: ₹49 up to ₹499 · FREE above ₹499</p>
                <p>COD: ₹49 below ₹699 · FREE at ₹699 or above</p>
              </div>
              <div className="border-t border-sand pt-3 flex justify-between text-base font-semibold">
                <span>Estimated Total (COD)</span>
                <span className="tabular-nums">{formatINR(estimatedTotal)}</span>
              </div>
            </div>

            {cart.hasStockIssues && (
              <p className="text-xs text-crimson bg-red-50/70 border border-crimson/30 p-3">
                Please resolve unavailable or over-stock items before checking out.
              </p>
            )}

            <Link
              to={cart.hasStockIssues ? '#' : '/checkout'}
              onClick={(e) => {
                if (cart.hasStockIssues) e.preventDefault();
              }}
              className={`btn-primary w-full py-3.5 ${
                cart.hasStockIssues ? 'opacity-50 pointer-events-none' : ''
              }`}
            >
              Proceed to Checkout <ArrowRight className="w-4 h-4" />
            </Link>
            <Link to="/shop" className="btn-outline w-full">
              Continue Shopping
            </Link>
          </aside>
        </div>
      )}
    </div>
  );
}
