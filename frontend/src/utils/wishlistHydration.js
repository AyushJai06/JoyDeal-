/**
 * Extracts normalized non-empty product IDs from saved wishlist items.
 */
export function extractWishlistIds(items = []) {
  if (!Array.isArray(items) || items.length === 0) {
    return [];
  }
  return Array.from(
    new Set(
      items
        .map((item) => (typeof item?.id === 'string' ? item.id.trim() : ''))
        .filter(Boolean)
    )
  );
}

/**
 * Prunes a cached wishlist hydration snapshot so removed items do not retain stale
 * checked markers if re-added later.
 */
export function pruneHydrationSnapshot(snapshot, items = []) {
  if (!snapshot) {
    return { accountKey: null, products: null, checkedIds: [] };
  }
  const activeIdSet = new Set(extractWishlistIds(items));
  const prevChecked = Array.isArray(snapshot.checkedIds) ? snapshot.checkedIds : [];
  const nextChecked = prevChecked.filter((id) => activeIdSet.has(id));
  const prevProducts = snapshot.products;
  const nextProducts = Array.isArray(prevProducts)
    ? prevProducts.filter((product) => activeIdSet.has(product?.id))
    : prevProducts;

  if (
    nextChecked.length === prevChecked.length &&
    (!Array.isArray(prevProducts) || nextProducts.length === prevProducts.length)
  ) {
    return snapshot;
  }

  return {
    ...snapshot,
    products: nextProducts,
    checkedIds: nextChecked,
  };
}

/**
 * Resolves saved local wishlist items against live backend catalog hydration state.
 * Never presents stale localStorage pricing/stock as verified or purchasable when
 * hydration is pending, failed, or reports an item removed/inactive.
 */
export function resolveWishlistItems(
  items = [],
  { hydratedProducts = null, checkedIds = null, loading = false, error = '' } = {}
) {
  if (!Array.isArray(items) || items.length === 0) {
    return [];
  }

  const hasHydratedList = Array.isArray(hydratedProducts);
  const liveMap = hasHydratedList
    ? new Map(hydratedProducts.map((product) => [product.id, product]))
    : new Map();
  const hasCheckedSet = checkedIds instanceof Set || Array.isArray(checkedIds);
  const checkedSet = hasCheckedSet
    ? checkedIds instanceof Set
      ? checkedIds
      : new Set(checkedIds)
    : null;

  return items.map((item) => {
    if (error) {
      return {
        product: {
          ...item,
          stock: 0,
        },
        hydrationStatus: 'unverified_error',
      };
    }

    if (hasHydratedList) {
      const liveProduct = liveMap.get(item.id);
      if (liveProduct) {
        return {
          product: liveProduct,
          hydrationStatus: 'verified',
        };
      }

      if (checkedSet ? checkedSet.has(item.id) : !loading) {
        return {
          product: {
            ...item,
            stock: 0,
          },
          hydrationStatus: 'unavailable',
        };
      }
    }

    return {
      product: {
        ...item,
        stock: 0,
      },
      hydrationStatus: loading ? 'verifying' : 'unverified_error',
    };
  });
}

export async function hydrateWishlistEntries(items = [], fetchByIds) {
  const ids = extractWishlistIds(items);
  if (ids.length === 0) {
    return [];
  }
  return fetchByIds(ids);
}
