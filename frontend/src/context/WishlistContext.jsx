import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { useAuth } from './AuthContext';

const WishlistContext = createContext(null);

function getStorageKey(userId) {
  return `joydeal_wishlist_${userId || 'guest'}`;
}

function readStoredWishlist(key) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item) => item && typeof item.id === 'string' && item.slug);
  } catch {
    return [];
  }
}

function toWishlistSnapshot(product) {
  if (!product?.id || !product?.slug) return null;
  return {
    id: product.id,
    slug: product.slug,
    name: product.name || 'Artwork Piece',
    price: Number(product.price || 0),
    discountPrice:
      product.discountPrice !== null && product.discountPrice !== undefined
        ? Number(product.discountPrice)
        : null,
    stock: Number(product.stock ?? 0),
    category: product.category
      ? {
          id: product.category.id || null,
          name: product.category.name || '',
          slug: product.category.slug || '',
        }
      : null,
    images: Array.isArray(product.images) ? product.images.slice(0, 2) : [],
    variants: Array.isArray(product.variants) ? product.variants : [],
  };
}

export function WishlistProvider({ children }) {
  const { user, loading: authLoading } = useAuth();
  const storageKey = getStorageKey(user?.id);
  const [items, setItems] = useState(() => readStoredWishlist(getStorageKey(null)));

  useEffect(() => {
    if (authLoading) return;
    setItems(readStoredWishlist(storageKey));
  }, [authLoading, storageKey]);

  const persist = useCallback(
    (nextItems) => {
      setItems(nextItems);
      try {
        localStorage.setItem(storageKey, JSON.stringify(nextItems));
      } catch {
        // Ignore storage quota or private-browsing restrictions
      }
    },
    [storageKey]
  );

  const isWishlisted = useCallback(
    (productId) => items.some((item) => item.id === productId),
    [items]
  );

  const toggleWishlist = useCallback(
    (product) => {
      if (!product?.id) return false;
      const exists = items.some((item) => item.id === product.id);
      if (exists) {
        persist(items.filter((item) => item.id !== product.id));
        return false;
      }
      const snapshot = toWishlistSnapshot(product);
      if (!snapshot) return false;
      persist([snapshot, ...items]);
      return true;
    },
    [items, persist]
  );

  const removeFromWishlist = useCallback(
    (productId) => {
      persist(items.filter((item) => item.id !== productId));
    },
    [items, persist]
  );

  const clearWishlist = useCallback(() => {
    persist([]);
  }, [persist]);

  return (
    <WishlistContext.Provider
      value={{
        items,
        wishlistCount: items.length,
        isWishlisted,
        toggleWishlist,
        removeFromWishlist,
        clearWishlist,
      }}
    >
      {children}
    </WishlistContext.Provider>
  );
}

export function useWishlist() {
  const ctx = useContext(WishlistContext);
  if (!ctx) throw new Error('useWishlist must be used inside WishlistProvider');
  return ctx;
}
