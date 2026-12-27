import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { useAuth } from './AuthContext';
import { cartService } from '../services/cartService';

const EMPTY_CART = {
  id: null,
  items: [],
  itemCount: 0,
  subtotal: 0,
  shippingCost: 0,
  freeShippingRemaining: 0,
  estimatedTotal: 0,
  shippingByMethod: null,
  shippingPolicy: null,
  hasStockIssues: false,
};

const CartContext = createContext(null);

export function CartProvider({ children }) {
  const { user, loading: authLoading } = useAuth();
  const [cart, setCart] = useState(EMPTY_CART);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const refreshCart = useCallback(async () => {
    if (!user) {
      setCart(EMPTY_CART);
      setError('');
      return EMPTY_CART;
    }
    setLoading(true);
    setError('');
    try {
      const next = await cartService.getCart();
      setCart(next || EMPTY_CART);
      return next;
    } catch (err) {
      setError(err.message || 'Unable to load shopping cart.');
      return null;
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      setCart(EMPTY_CART);
      setError('');
      return;
    }
    refreshCart();
  }, [authLoading, user, refreshCart]);

  const addItem = useCallback(async (payload) => {
    const updated = await cartService.addItem(payload);
    setCart(updated || EMPTY_CART);
    return updated;
  }, []);

  const updateItem = useCallback(async (itemId, payload) => {
    const updated = await cartService.updateItem(itemId, payload);
    setCart(updated || EMPTY_CART);
    return updated;
  }, []);

  const removeItem = useCallback(async (itemId) => {
    const updated = await cartService.removeItem(itemId);
    setCart(updated || EMPTY_CART);
    return updated;
  }, []);

  const clearCart = useCallback(async () => {
    const updated = await cartService.clearCart();
    setCart(updated || EMPTY_CART);
    return updated;
  }, []);

  const resetLocalCart = useCallback(() => {
    setCart(EMPTY_CART);
  }, []);

  return (
    <CartContext.Provider
      value={{
        cart,
        loading,
        error,
        refreshCart,
        addItem,
        updateItem,
        removeItem,
        clearCart,
        resetLocalCart,
        itemCount: cart?.itemCount || 0,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart must be used inside CartProvider');
  return ctx;
}
