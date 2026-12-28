import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, ArrowRight, Heart, RefreshCw, Trash2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useWishlist } from '../context/WishlistContext';
import { productService } from '../services/productService';
import {
  extractWishlistIds,
  hydrateWishlistEntries,
  pruneHydrationSnapshot,
  resolveWishlistItems,
} from '../utils/wishlistHydration';
import { ProductCard } from '../components/ProductCard';

export function WishlistPage() {
  const { user, loading: authLoading } = useAuth();
  const { items, clearWishlist } = useWishlist();
  const canHydrate = !authLoading && items.length > 0;
  const accountKey = user?.id || 'guest';

  const [hydrationState, setHydrationState] = useState({
    accountKey,
    products: null,
    checkedIds: [],
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const checkedIdsRef = useRef(new Set());
  const activeAccountRef = useRef(accountKey);
  const activeRunIdRef = useRef(0);
  const itemsRef = useRef(items);
  itemsRef.current = items;

  const runHydration = useCallback(async ({ forceAll = false } = {}) => {
    const currentItems = itemsRef.current;
    const requestedIds = extractWishlistIds(currentItems);
    if (authLoading || requestedIds.length === 0) {
      setLoading(false);
      setError('');
      return;
    }

    const accountChanged = activeAccountRef.current !== accountKey;
    if (forceAll || accountChanged) {
      checkedIdsRef.current = new Set();
      activeAccountRef.current = accountKey;
      setHydrationState({ accountKey, products: null, checkedIds: [] });
    }

    const targetIds = forceAll || accountChanged
      ? requestedIds
      : requestedIds.filter((id) => !checkedIdsRef.current.has(id));

    if (targetIds.length === 0) {
      return;
    }

    const runId = ++activeRunIdRef.current;
    setLoading(true);
    setError('');

    try {
      const fetched = await hydrateWishlistEntries(currentItems, productService.getByIds);
      if (runId !== activeRunIdRef.current) return;

      const safeList = Array.isArray(fetched) ? fetched : [];
      const latestIdSet = new Set(extractWishlistIds(itemsRef.current));
      const stillPresentIds = requestedIds.filter((id) => latestIdSet.has(id));
      checkedIdsRef.current = new Set(stillPresentIds);
      setHydrationState({
        accountKey,
        products: safeList.filter((product) => latestIdSet.has(product?.id)),
        checkedIds: stillPresentIds,
      });
    } catch (err) {
      if (runId !== activeRunIdRef.current) return;
      setError(err.message || 'Unable to verify live pricing and stock.');
    } finally {
      if (runId === activeRunIdRef.current) {
        setLoading(false);
      }
    }
  }, [authLoading, accountKey]);

  useEffect(() => {
    if (authLoading) return;

    if (items.length === 0) {
      activeRunIdRef.current += 1;
      checkedIdsRef.current = new Set();
      activeAccountRef.current = accountKey;
      setHydrationState({ accountKey, products: null, checkedIds: [] });
      setLoading(false);
      setError('');
      return;
    }

    const currentIds = extractWishlistIds(items);
    const currentIdSet = new Set(currentIds);
    for (const id of Array.from(checkedIdsRef.current)) {
      if (!currentIdSet.has(id)) {
        checkedIdsRef.current.delete(id);
      }
    }

    const accountChanged = activeAccountRef.current !== accountKey;
    if (!accountChanged) {
      setHydrationState((prev) =>
        prev.accountKey === accountKey ? pruneHydrationSnapshot(prev, items) : prev
      );
    }

    const hasUncheckedItem = currentIds.some((id) => !checkedIdsRef.current.has(id));
    if (accountChanged || hasUncheckedItem) {
      runHydration({ forceAll: accountChanged });
    }
  }, [authLoading, accountKey, items, runHydration]);

  const resolvedEntries = useMemo(() => {
    if (!canHydrate) return [];
    const isAccountMismatch = hydrationState.accountKey !== accountKey;
    if (isAccountMismatch) {
      return resolveWishlistItems(items, {
        hydratedProducts: null,
        checkedIds: null,
        loading: !error,
        error,
      });
    }

    const checkedSet = new Set(hydrationState.checkedIds);
    const hasUncheckedInRender = extractWishlistIds(items).some((id) => !checkedSet.has(id));

    return resolveWishlistItems(items, {
      hydratedProducts: hydrationState.products,
      checkedIds: hydrationState.checkedIds,
      loading: loading || (!error && hasUncheckedInRender),
      error,
    });
  }, [canHydrate, accountKey, items, hydrationState, loading, error]);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-8">
      <div className="border-b border-sand pb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-gold-dark">
            Saved Artwork
          </p>
          <h1 className="font-serif text-4xl sm:text-5xl font-medium mt-1">
            Wishlist ({items.length})
          </h1>
        </div>
        {items.length > 0 && (
          <button
            type="button"
            onClick={clearWishlist}
            className="text-xs font-semibold uppercase tracking-wider text-crimson hover:underline inline-flex items-center gap-1.5"
          >
            <Trash2 className="w-3.5 h-3.5" /> Clear Wishlist
          </button>
        )}
      </div>

      {canHydrate && error && (
        <div
          role="status"
          className="border border-gold/50 bg-gold-soft/45 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-charcoal"
        >
          <span className="inline-flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-gold-dark shrink-0" />
            Unable to verify live prices and stock right now ({error}). Saved items remain intact.
          </span>
          <button
            type="button"
            onClick={() => runHydration({ forceAll: true })}
            disabled={loading}
            className="inline-flex items-center gap-1.5 font-semibold uppercase tracking-wider underline hover:text-gold-dark disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Retry
          </button>
        </div>
      )}

      {items.length === 0 ? (
        <div className="bg-surface border border-sand py-20 px-4 text-center space-y-4">
          <Heart className="w-9 h-9 text-gold mx-auto" />
          <h2 className="font-serif text-3xl text-charcoal">Your wishlist is empty</h2>
          <p className="text-sm text-muted max-w-md mx-auto">
            Save your favourite frames, prints, postcards, or wallpapers to compare pieces before ordering.
          </p>
          <Link to="/shop" className="btn-primary">
            Explore Catalog <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-5 sm:gap-6">
          {resolvedEntries.map(({ product, hydrationStatus }) => (
            <ProductCard
              key={product.id}
              product={product}
              hydrationStatus={hydrationStatus}
            />
          ))}
        </div>
      )}
    </div>
  );
}
