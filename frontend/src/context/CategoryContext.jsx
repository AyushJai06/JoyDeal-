import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { categoryService } from '../services/categoryService';

const CategoryContext = createContext(null);

export function CategoryProvider({ children }) {
  const [categories, setCategories] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const mountedRef = useRef(true);
  const inflightContextLoadRef = useRef(null);
  const epochRef = useRef(0);

  useEffect(() => {
    mountedRef.current = true;
    const unsubscribe = categoryService.subscribeCacheInvalidation(() => {
      epochRef.current += 1;
      inflightContextLoadRef.current = null;
      if (mountedRef.current) {
        setCategories(null);
      }
    });
    return () => {
      mountedRef.current = false;
      unsubscribe();
    };
  }, []);

  const loadCategories = useCallback(async ({ forceRefresh = false } = {}) => {
    if (!forceRefresh && inflightContextLoadRef.current) {
      return inflightContextLoadRef.current;
    }

    if (forceRefresh) {
      epochRef.current += 1;
      inflightContextLoadRef.current = null;
    }

    const activeEpoch = epochRef.current;
    if (mountedRef.current) {
      setLoading(true);
      setError('');
    }

    let pendingPromise = null;
    pendingPromise = categoryService
      .getAll({ forceRefresh })
      .then((list) => {
        const normalized = Array.isArray(list) ? list : [];
        if (mountedRef.current && activeEpoch === epochRef.current) {
          setCategories(normalized);
        }
        return normalized;
      })
      .catch((err) => {
        if (mountedRef.current && activeEpoch === epochRef.current) {
          setError(err.message || 'Failed to load categories.');
        }
        return null;
      })
      .finally(() => {
        if (inflightContextLoadRef.current === pendingPromise) {
          inflightContextLoadRef.current = null;
        }
        if (mountedRef.current && activeEpoch === epochRef.current) {
          setLoading(false);
        }
      });

    inflightContextLoadRef.current = pendingPromise;
    return pendingPromise;
  }, []);

  const ensureCategories = useCallback(() => {
    if (categories !== null) return Promise.resolve(categories);
    return loadCategories({ forceRefresh: false });
  }, [categories, loadCategories]);

  const refreshCategories = useCallback(
    () => loadCategories({ forceRefresh: true }),
    [loadCategories]
  );

  const invalidateCategories = useCallback(() => {
    categoryService.invalidatePublicCache();
  }, []);

  return (
    <CategoryContext.Provider
      value={{
        categories,
        loading,
        error,
        ensureCategories,
        refreshCategories,
        invalidateCategories,
      }}
    >
      {children}
    </CategoryContext.Provider>
  );
}

export function useCategories({ autoLoad = true } = {}) {
  const ctx = useContext(CategoryContext);
  if (!ctx) throw new Error('useCategories must be used inside CategoryProvider');

  useEffect(() => {
    if (autoLoad && ctx.categories === null) {
      ctx.ensureCategories();
    }
  }, [autoLoad, ctx.categories, ctx.ensureCategories]);

  return ctx;
}
