import { useCallback, useEffect, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  FilterX,
  Package,
  Pencil,
  RefreshCw,
  Search,
  Trash2,
} from 'lucide-react';
import { adminService } from '../services/adminService';
import { formatINR } from '../services/api';
import { LoadingSpinner } from './LoadingSpinner';
import { ErrorMessage } from './ErrorMessage';

const INITIAL_FILTERS = {
  search: '',
  category: '',
  isActive: '',
  sort: 'newest',
  page: 1,
  limit: 12,
};

function ProductStatusBadge({ isActive }) {
  return (
    <span
      className={`inline-block px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider whitespace-nowrap ${
        isActive
          ? 'bg-green-50 text-forest border border-forest/20'
          : 'bg-sand/50 text-muted border border-sand'
      }`}
    >
      {isActive ? 'Active' : 'Hidden'}
    </span>
  );
}

export function AdminProductsManager({
  categories = [],
  editingProductId = null,
  refreshTick = 0,
  onEditProduct,
  onDeleteProduct,
}) {
  const [filters, setFilters] = useState(INITIAL_FILTERS);
  const [searchInput, setSearchInput] = useState('');
  const [items, setItems] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, limit: 12, total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadProducts = useCallback(async (activeFilters = filters) => {
    setLoading(true);
    setError('');
    try {
      const params = {
        page: activeFilters.page,
        limit: activeFilters.limit,
        sort: activeFilters.sort,
      };
      if (activeFilters.search.trim()) params.search = activeFilters.search.trim();
      if (activeFilters.category) params.category = activeFilters.category;
      if (activeFilters.isActive !== '') params.isActive = activeFilters.isActive;

      const res = await adminService.getProducts(params);
      setItems(Array.isArray(res?.items) ? res.items : []);
      setPagination(
        res?.pagination || {
          page: activeFilters.page,
          limit: activeFilters.limit,
          total: 0,
          totalPages: 1,
        }
      );
    } catch (err) {
      setError(err.message || 'Unable to load catalog products.');
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    loadProducts(filters);
  }, [filters, refreshTick, loadProducts]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    setFilters((prev) => ({ ...prev, search: searchInput, page: 1 }));
  };

  const handleResetFilters = () => {
    setSearchInput('');
    setFilters(INITIAL_FILTERS);
  };

  const hasActiveFilters =
    Boolean(filters.search.trim()) ||
    Boolean(filters.category) ||
    filters.isActive !== '' ||
    filters.sort !== INITIAL_FILTERS.sort;

  return (
    <div className="space-y-4">
      <div className="bg-surface border border-sand p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-serif text-2xl font-medium">Catalog Products</h2>
            <p className="text-xs text-muted">
              Search by product name or SKU, filter by category or visibility, and paginate results.
            </p>
          </div>
          <button
            type="button"
            onClick={() => loadProducts(filters)}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-sand bg-ivory text-charcoal hover:border-charcoal transition-colors disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>

        <form onSubmit={handleSearchSubmit} className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
          <div className="md:col-span-5 relative flex items-center">
            <Search className="w-4 h-4 text-muted absolute left-3 pointer-events-none" />
            <input
              type="search"
              aria-label="Search products by name or SKU"
              placeholder="Search product name or SKU..."
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              className="input-field pl-9 w-full"
            />
          </div>

          <select
            aria-label="Filter by category"
            value={filters.category}
            onChange={(e) => setFilters((prev) => ({ ...prev, category: e.target.value, page: 1 }))}
            className="input-field md:col-span-3"
          >
            <option value="">All Categories</option>
            {categories.map((cat) => (
              <option key={cat.id} value={cat.id}>
                {cat.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by product status"
            value={filters.isActive}
            onChange={(e) => setFilters((prev) => ({ ...prev, isActive: e.target.value, page: 1 }))}
            className="input-field md:col-span-2"
          >
            <option value="">All Statuses</option>
            <option value="true">Active</option>
            <option value="false">Hidden</option>
          </select>

          <select
            aria-label="Sort products"
            value={filters.sort}
            onChange={(e) => setFilters((prev) => ({ ...prev, sort: e.target.value, page: 1 }))}
            className="input-field md:col-span-2"
          >
            <option value="newest">Newest</option>
            <option value="name_asc">Name A–Z</option>
            <option value="price_asc">Price Low–High</option>
            <option value="price_desc">Price High–Low</option>
          </select>

          <div className="md:col-span-12 flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="flex flex-wrap items-center gap-2">
              <button type="submit" className="btn-primary py-2 px-4 text-xs">
                Search
              </button>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-sand bg-ivory text-charcoal hover:border-charcoal transition-colors"
                >
                  <FilterX className="w-3.5 h-3.5" /> Reset
                </button>
              )}
            </div>
            <span className="text-xs text-muted tabular-nums">
              Showing {items.length} of {pagination.total} product{pagination.total === 1 ? '' : 's'}
            </span>
          </div>
        </form>
      </div>

      {loading && <LoadingSpinner label="Loading products..." />}
      {error && <ErrorMessage message={error} onRetry={() => loadProducts(filters)} />}

      {!loading && !error && items.length === 0 && (
        <div className="bg-surface border border-sand p-8 text-center space-y-2">
          <Package className="w-7 h-7 text-muted mx-auto" />
          <p className="text-sm font-medium text-charcoal">No matching products found</p>
          <p className="text-xs text-muted">
            {hasActiveFilters
              ? 'Try clearing your search query or adjusting the category/status filters.'
              : 'Create your first product using the form above.'}
          </p>
        </div>
      )}

      {!loading && !error && items.length > 0 && (
        <>
          {/* Desktop Table */}
          <div className="hidden md:block bg-surface border border-sand overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-ivory border-b border-sand uppercase tracking-wider text-muted">
                <tr>
                  <th className="p-3">Image</th>
                  <th className="p-3">Product</th>
                  <th className="p-3">SKU</th>
                  <th className="p-3">Category</th>
                  <th className="p-3">Price</th>
                  <th className="p-3">Stock</th>
                  <th className="p-3">Status</th>
                  <th className="p-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-sand/70">
                {items.map((p) => {
                  const primaryImg =
                    p.images?.find((img) => img.isPrimary)?.imageUrl || p.images?.[0]?.imageUrl;
                  const imageCount = p.images?.length || 0;

                  return (
                    <tr key={p.id} className={editingProductId === p.id ? 'bg-gold-soft/40' : ''}>
                      <td className="p-3">
                        <div className="flex items-center gap-2">
                          <div className="w-11 h-14 bg-sand/40 overflow-hidden border border-sand shrink-0">
                            {primaryImg ? (
                              <img
                                src={primaryImg}
                                alt={p.name}
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <div className="w-full h-full flex items-center justify-center text-[9px] text-muted">
                                None
                              </div>
                            )}
                          </div>
                          <span className="text-[10px] font-mono text-muted">
                            {imageCount} img{imageCount === 1 ? '' : 's'}
                          </span>
                        </div>
                      </td>
                      <td className="p-3 font-medium">{p.name}</td>
                      <td className="p-3 font-mono text-muted">{p.sku}</td>
                      <td className="p-3">{p.category?.name}</td>
                      <td className="p-3 tabular-nums">
                        {formatINR(p.discountPrice || p.price)}
                      </td>
                      <td className="p-3 tabular-nums">{p.stock}</td>
                      <td className="p-3">
                        <ProductStatusBadge isActive={p.isActive} />
                      </td>
                      <td className="p-3 text-right space-x-3 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => onEditProduct?.(p)}
                          className="text-charcoal hover:text-gold-dark hover:underline inline-flex items-center gap-1"
                        >
                          <Pencil className="w-3.5 h-3.5" /> Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteProduct?.(p)}
                          className="text-crimson hover:underline inline-flex items-center gap-1"
                        >
                          <Trash2 className="w-3.5 h-3.5" /> Delete
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile Card Layout */}
          <div className="md:hidden space-y-3">
            {items.map((p) => {
              const primaryImg =
                p.images?.find((img) => img.isPrimary)?.imageUrl || p.images?.[0]?.imageUrl;
              const imageCount = p.images?.length || 0;

              return (
                <div
                  key={p.id}
                  className={`bg-surface border border-sand p-4 space-y-3 ${
                    editingProductId === p.id ? 'bg-gold-soft/30 border-gold' : ''
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <div className="w-14 h-16 bg-sand/40 overflow-hidden border border-sand shrink-0">
                      {primaryImg ? (
                        <img src={primaryImg} alt={p.name} className="w-full h-full object-cover" />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-[9px] text-muted">
                          None
                        </div>
                      )}
                    </div>
                    <div className="flex-1 min-w-0 space-y-1">
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-sm font-medium text-charcoal leading-snug break-words">
                          {p.name}
                        </p>
                        <ProductStatusBadge isActive={p.isActive} />
                      </div>
                      <p className="text-[11px] font-mono text-muted break-all">{p.sku}</p>
                      <p className="text-xs text-muted">{p.category?.name}</p>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2 border-t border-sand/60 pt-2.5 text-xs">
                    <div>
                      <p className="text-[10px] uppercase tracking-wider text-muted">Price</p>
                      <p className="font-medium tabular-nums">
                        {formatINR(p.discountPrice || p.price)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] uppercase tracking-wider text-muted">Stock</p>
                      <p className="font-medium tabular-nums">{p.stock}</p>
                    </div>
                    <div>
                      <p className="text-[10px] uppercase tracking-wider text-muted">Images</p>
                      <p className="font-mono text-muted">{imageCount}</p>
                    </div>
                  </div>

                  <div className="flex items-center justify-end gap-4 border-t border-sand/60 pt-2.5 text-xs">
                    <button
                      type="button"
                      onClick={() => onEditProduct?.(p)}
                      className="text-charcoal hover:text-gold-dark inline-flex items-center gap-1 font-medium"
                    >
                      <Pencil className="w-3.5 h-3.5" /> Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteProduct?.(p)}
                      className="text-crimson hover:underline inline-flex items-center gap-1 font-medium"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Delete
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {pagination.totalPages > 1 && (
            <div className="flex flex-wrap items-center justify-between gap-3 bg-surface border border-sand px-4 py-3 text-xs">
              <span className="text-muted tabular-nums">
                Page {pagination.page} of {pagination.totalPages} · {pagination.total} total
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={pagination.page <= 1 || loading}
                  onClick={() =>
                    setFilters((prev) => ({ ...prev, page: Math.max(1, prev.page - 1) }))
                  }
                  className="inline-flex items-center gap-1 px-3 py-1.5 border border-sand bg-ivory disabled:opacity-40"
                >
                  <ChevronLeft className="w-3.5 h-3.5" /> Previous
                </button>
                <button
                  type="button"
                  disabled={pagination.page >= pagination.totalPages || loading}
                  onClick={() =>
                    setFilters((prev) => ({
                      ...prev,
                      page: Math.min(pagination.totalPages, prev.page + 1),
                    }))
                  }
                  className="inline-flex items-center gap-1 px-3 py-1.5 border border-sand bg-ivory disabled:opacity-40"
                >
                  Next <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
