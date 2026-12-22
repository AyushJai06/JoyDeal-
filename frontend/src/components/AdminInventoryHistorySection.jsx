import { useCallback, useEffect, useState } from 'react';
import {
  History,
  Info,
  RefreshCw,
  Search,
  User,
  X,
} from 'lucide-react';
import { adminService } from '../services/adminService';
import { LoadingSpinner } from './LoadingSpinner';
import { ErrorMessage } from './ErrorMessage';
import {
  formatInventoryDateTime,
  MOVEMENT_TYPE_META,
} from '../utils/inventoryUi';

const INITIAL_FILTERS = {
  search: '',
  movementType: '',
  startDate: '',
  endDate: '',
  page: 1,
  limit: 20,
};

export function AdminInventoryHistorySection({
  refreshTrigger = 0,
  productFilter = null,
  onClearProductFilter,
}) {
  const [filters, setFilters] = useState(INITIAL_FILTERS);
  const [searchInput, setSearchInput] = useState('');
  const [items, setItems] = useState([]);
  const [historyTableReady, setHistoryTableReady] = useState(true);
  const [pagination, setPagination] = useState({ page: 1, limit: 20, total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const loadHistory = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = {
        page: filters.page,
        limit: filters.limit,
      };
      if (filters.search) params.search = filters.search;
      if (filters.movementType) params.movementType = filters.movementType;
      if (filters.startDate) params.startDate = filters.startDate;
      if (filters.endDate) params.endDate = filters.endDate;
      if (productFilter?.id) params.productId = productFilter.id;

      const res = await adminService.getInventoryHistory(params);
      setItems(Array.isArray(res?.data) ? res.data : []);
      setHistoryTableReady(res?.historyTableReady !== false);
      setPagination(
        res?.pagination || { page: filters.page, limit: filters.limit, total: 0, totalPages: 1 }
      );
    } catch (err) {
      setError(err.message || 'Unable to load inventory movement history.');
    } finally {
      setLoading(false);
    }
  }, [filters, productFilter?.id, refreshTrigger]);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    setFilters((prev) => ({ ...prev, search: searchInput.trim(), page: 1 }));
  };

  const resetFilters = () => {
    setSearchInput('');
    setFilters(INITIAL_FILTERS);
    onClearProductFilter?.();
  };

  const hasActiveFilters =
    Boolean(filters.search) ||
    Boolean(filters.movementType) ||
    Boolean(filters.startDate) ||
    Boolean(filters.endDate) ||
    Boolean(productFilter?.id);

  return (
    <div className="space-y-4">
      {!historyTableReady && (
        <div className="border border-amber-200 bg-amber-50/80 px-4 py-3.5 flex items-start gap-3 text-sm text-amber-900">
          <Info className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="font-semibold">Inventory History Migration Pending</p>
            <p className="text-xs text-amber-800 leading-relaxed">
              The additive <code>InventoryMovement</code> database migration is prepared locally and not yet applied to production PostgreSQL. Stock adjustments and order stock updates work normally, and immutable audit entries will automatically appear here once the migration is deployed.
            </p>
          </div>
        </div>
      )}

      {/* Product scope pill if opened for a specific item */}
      {productFilter?.id && (
        <div className="flex flex-wrap items-center justify-between gap-2 bg-surface border border-sand px-4 py-2.5 text-xs">
          <span>
            Showing movement history for{' '}
            <strong className="text-charcoal">{productFilter.name}</strong>
            {productFilter.sku ? ` (${productFilter.sku})` : ''}
          </span>
          <button
            type="button"
            onClick={onClearProductFilter}
            className="inline-flex items-center gap-1 text-muted hover:text-charcoal uppercase tracking-wider font-medium"
          >
            <X className="w-3.5 h-3.5" /> Show All Products
          </button>
        </div>
      )}

      {/* Filters Bar */}
      <div className="bg-surface border border-sand p-4 space-y-3">
        <div className="flex flex-col lg:flex-row gap-3">
          <form onSubmit={handleSearchSubmit} className="flex-1 flex gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search product, SKU, reason, or admin..."
                className="w-full border border-sand bg-white pl-9 pr-3 py-2 text-sm focus:outline-none focus:border-gold"
              />
            </div>
            <button
              type="submit"
              className="px-4 py-2 bg-obsidian text-ivory text-xs uppercase tracking-wider hover:bg-charcoal transition-colors"
            >
              Search
            </button>
          </form>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <select
              aria-label="Filter by movement type"
              value={filters.movementType}
              onChange={(e) =>
                setFilters((prev) => ({ ...prev, movementType: e.target.value, page: 1 }))
              }
              className="border border-sand bg-white px-3 py-2 text-xs focus:outline-none focus:border-gold"
            >
              <option value="">All Movement Types</option>
              <option value="INCREASE">Manual Increase</option>
              <option value="DECREASE">Manual Decrease</option>
              <option value="SET">Manual Exact Set</option>
              <option value="ORDER_DEDUCT">Order Deduction</option>
              <option value="ORDER_RESTORE">Order Restoration</option>
            </select>

            <input
              type="date"
              aria-label="History start date"
              value={filters.startDate}
              onChange={(e) =>
                setFilters((prev) => ({ ...prev, startDate: e.target.value, page: 1 }))
              }
              className="border border-sand bg-white px-3 py-2 text-xs focus:outline-none focus:border-gold"
            />

            <input
              type="date"
              aria-label="History end date"
              value={filters.endDate}
              onChange={(e) =>
                setFilters((prev) => ({ ...prev, endDate: e.target.value, page: 1 }))
              }
              className="border border-sand bg-white px-3 py-2 text-xs focus:outline-none focus:border-gold"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-sand/60 text-xs text-muted">
          <span>
            {pagination.total} {pagination.total === 1 ? 'movement' : 'movements'} recorded
          </span>
          <div className="flex items-center gap-3">
            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="underline hover:text-charcoal"
              >
                Reset Filters
              </button>
            )}
            <button
              type="button"
              onClick={loadHistory}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 border border-sand bg-white hover:border-charcoal text-charcoal disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          </div>
        </div>
      </div>

      {error && <ErrorMessage message={error} onRetry={loadHistory} />}

      {loading ? (
        <LoadingSpinner label="Loading inventory movement history..." />
      ) : items.length === 0 ? (
        <div className="bg-surface border border-sand p-10 text-center space-y-2">
          <History className="w-8 h-8 text-muted mx-auto" />
          <p className="font-serif text-xl text-charcoal">No Inventory Movements Found</p>
          <p className="text-xs text-muted max-w-md mx-auto">
            {historyTableReady
              ? 'No stock adjustments or order movements matched your current filters.'
              : 'No movement logs are stored yet while the InventoryMovement migration is pending.'}
          </p>
        </div>
      ) : (
        <>
          {/* Desktop Table */}
          <div className="hidden md:block bg-surface border border-sand overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-white border-b border-sand text-[11px] uppercase tracking-wider text-muted">
                <tr>
                  <th className="py-3 px-4 font-semibold">Date &amp; Time</th>
                  <th className="py-3 px-4 font-semibold">Product &amp; Variant</th>
                  <th className="py-3 px-4 font-semibold">Type</th>
                  <th className="py-3 px-4 font-semibold">Stock Change</th>
                  <th className="py-3 px-4 font-semibold">Reason</th>
                  <th className="py-3 px-4 font-semibold">Responsible</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-sand">
                {items.map((entry) => {
                  const meta = MOVEMENT_TYPE_META[entry.movementType] || {
                    label: entry.movementType,
                    badgeClass: 'bg-stone-100 text-charcoal border-sand',
                  };
                  const delta = Number(entry.quantityDelta || 0);
                  const deltaStr = delta > 0 ? `+${delta}` : `${delta}`;
                  return (
                    <tr key={entry.id} className="hover:bg-white/60 transition-colors align-top">
                      <td className="py-3.5 px-4 text-xs text-muted whitespace-nowrap">
                        {formatInventoryDateTime(entry.createdAt)}
                      </td>
                      <td className="py-3.5 px-4">
                        <p className="font-medium text-charcoal">{entry.productName}</p>
                        <p className="text-[11px] text-muted font-mono">{entry.sku}</p>
                        {entry.variantLabel && (
                          <span className="inline-block mt-1 px-2 py-0.5 text-[11px] bg-white border border-sand text-charcoal">
                            {entry.variantLabel}
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span
                          className={`inline-block px-2 py-0.5 text-[11px] border font-medium ${meta.badgeClass}`}
                        >
                          {meta.label}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap tabular-nums">
                        <div className="flex items-center gap-2">
                          <span className="text-muted text-xs">{entry.previousStock}</span>
                          <span className="text-muted text-xs">→</span>
                          <span className="font-semibold text-charcoal">{entry.newStock}</span>
                          <span
                            className={`text-xs font-semibold px-1.5 py-0.5 ${
                              delta > 0
                                ? 'text-emerald-700 bg-emerald-50'
                                : delta < 0
                                ? 'text-crimson bg-red-50'
                                : 'text-muted bg-stone-100'
                            }`}
                          >
                            {deltaStr}
                          </span>
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-xs text-charcoal max-w-xs">
                        <p className="leading-relaxed">{entry.reason}</p>
                        {entry.order?.orderNumber && (
                          <span className="inline-block mt-1 text-[11px] font-mono text-muted">
                            Order: {entry.order.orderNumber}
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-xs">
                        <div className="flex items-center gap-1.5 text-charcoal">
                          <User className="w-3.5 h-3.5 text-muted shrink-0" />
                          <span>{entry.performedByName || 'System'}</span>
                        </div>
                        {entry.performedByEmail && (
                          <p className="text-[11px] text-muted pl-5">{entry.performedByEmail}</p>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile Cards */}
          <div className="md:hidden space-y-3">
            {items.map((entry) => {
              const meta = MOVEMENT_TYPE_META[entry.movementType] || {
                label: entry.movementType,
                badgeClass: 'bg-stone-100 text-charcoal border-sand',
              };
              const delta = Number(entry.quantityDelta || 0);
              const deltaStr = delta > 0 ? `+${delta}` : `${delta}`;
              return (
                <div key={entry.id} className="bg-surface border border-sand p-4 space-y-2.5 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-semibold text-sm text-charcoal">{entry.productName}</p>
                      <p className="font-mono text-[11px] text-muted">{entry.sku}</p>
                    </div>
                    <span className={`px-2 py-0.5 text-[11px] border ${meta.badgeClass}`}>
                      {meta.label}
                    </span>
                  </div>
                  {entry.variantLabel && (
                    <span className="inline-block px-2 py-0.5 bg-white border border-sand">
                      Variant: {entry.variantLabel}
                    </span>
                  )}
                  <div className="flex items-center justify-between bg-white border border-sand/80 px-3 py-2 tabular-nums">
                    <span className="text-muted">
                      Stock: <strong className="text-charcoal">{entry.previousStock}</strong> →{' '}
                      <strong className="text-charcoal">{entry.newStock}</strong>
                    </span>
                    <span
                      className={`font-semibold ${
                        delta > 0 ? 'text-emerald-700' : delta < 0 ? 'text-crimson' : 'text-muted'
                      }`}
                    >
                      {deltaStr} units
                    </span>
                  </div>
                  <p className="text-charcoal">{entry.reason}</p>
                  <div className="flex items-center justify-between text-[11px] text-muted pt-1 border-t border-sand/60">
                    <span>{entry.performedByName || entry.performedByEmail || 'System'}</span>
                    <span>{formatInventoryDateTime(entry.createdAt)}</span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Pagination */}
          {pagination.totalPages > 1 && (
            <div className="flex items-center justify-between bg-surface border border-sand px-4 py-3 text-xs">
              <span className="text-muted">
                Page {pagination.page} of {pagination.totalPages} ({pagination.total} records)
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={pagination.page <= 1}
                  onClick={() => setFilters((prev) => ({ ...prev, page: prev.page - 1 }))}
                  className="px-3 py-1.5 border border-sand bg-white hover:border-charcoal disabled:opacity-40"
                >
                  Previous
                </button>
                <button
                  type="button"
                  disabled={pagination.page >= pagination.totalPages}
                  onClick={() => setFilters((prev) => ({ ...prev, page: prev.page + 1 }))}
                  className="px-3 py-1.5 border border-sand bg-white hover:border-charcoal disabled:opacity-40"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
