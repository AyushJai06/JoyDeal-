import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Boxes,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  History,
  ImageOff,
  Layers,
  Package,
  PackageX,
  RefreshCw,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { adminService } from '../services/adminService';
import { categoryService } from '../services/categoryService';
import { LoadingSpinner } from './LoadingSpinner';
import { ErrorMessage } from './ErrorMessage';
import { AdminInventoryHistorySection } from './AdminInventoryHistorySection';
import {
  ADJUSTMENT_REASON_PRESETS,
  ADJUSTMENT_TYPE_META,
  deriveStockStatus,
  formatInventoryDateTime,
  MOVEMENT_TYPE_META,
  previewAdjustedStock,
  STOCK_STATUS_META,
} from '../utils/inventoryUi';

const INITIAL_FILTERS = {
  search: '',
  categoryId: '',
  stockStatus: '',
  sort: 'updated_desc',
  page: 1,
  limit: 12,
};

function StockStatusBadge({ status, stock }) {
  const meta = STOCK_STATUS_META[status] || STOCK_STATUS_META.IN_STOCK;
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 text-[11px] font-medium border ${meta.badgeClass}`}
    >
      <span className={`w-1.5 h-1.5 rounded-full ${meta.dotClass}`} />
      <span>{meta.label}</span>
      {stock !== undefined && <span className="tabular-nums opacity-80">({stock})</span>}
    </span>
  );
}

export function AdminInventoryManager({ categories: propCategories, onInventoryUpdated }) {
  const [subView, setSubView] = useState('levels'); // 'levels' | 'history'
  const [filters, setFilters] = useState(INITIAL_FILTERS);
  const [searchInput, setSearchInput] = useState('');
  const [fetchedCategories, setFetchedCategories] = useState([]);
  const hasExternalCategories = propCategories !== undefined;
  const categories = Array.isArray(propCategories) ? propCategories : fetchedCategories;

  const [items, setItems] = useState([]);
  const [summary, setSummary] = useState({
    totalProducts: 0,
    totalAvailableStock: 0,
    lowStockProducts: 0,
    outOfStockProducts: 0,
    inStockProducts: 0,
    totalVariants: 0,
    totalVariantStock: 0,
    lowStockThreshold: 10,
    historyTableReady: true,
  });
  const [pagination, setPagination] = useState({ page: 1, limit: 12, total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [feedback, setFeedback] = useState(null);
  const [historyRefreshTick, setHistoryRefreshTick] = useState(0);
  const [historyProductFilter, setHistoryProductFilter] = useState(null);

  // Expanded variant rows per product card/row
  const [expandedVariantRows, setExpandedVariantRows] = useState({});

  // Detail modal state (GET /api/admin/inventory/:id)
  const [detailTargetId, setDetailTargetId] = useState(null);
  const [detailData, setDetailData] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState(null);

  // Adjustment modal + confirmation modal state
  const [adjustProduct, setAdjustProduct] = useState(null);
  const [adjustVariantId, setAdjustVariantId] = useState('');
  const [adjustType, setAdjustType] = useState('INCREASE');
  const [adjustQuantity, setAdjustQuantity] = useState('');
  const [adjustReason, setAdjustReason] = useState('');
  const [adjustValidationError, setAdjustValidationError] = useState(null);
  const [pendingConfirmation, setPendingConfirmation] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState(null);
  const submittingRef = useRef(false);

  useEffect(() => {
    if (hasExternalCategories) return;
    categoryService
      .getAll()
      .then((cats) => setFetchedCategories(Array.isArray(cats) ? cats : []))
      .catch(() => {});
  }, [hasExternalCategories]);

  const loadInventory = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = {
        page: filters.page,
        limit: filters.limit,
        sort: filters.sort,
      };
      if (filters.search) params.search = filters.search;
      if (filters.categoryId) params.categoryId = filters.categoryId;
      if (filters.stockStatus) params.stockStatus = filters.stockStatus;

      const res = await adminService.getInventory(params);
      setItems(Array.isArray(res?.data) ? res.data : []);
      if (res?.summary) {
        setSummary(res.summary);
      }
      setPagination(
        res?.pagination || { page: filters.page, limit: filters.limit, total: 0, totalPages: 1 }
      );
    } catch (err) {
      setError(err.message || 'Unable to load inventory records.');
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    loadInventory();
  }, [loadInventory]);

  const openDetailModal = async (productId) => {
    setDetailTargetId(productId);
    setDetailLoading(true);
    setDetailError(null);
    setDetailData(null);
    try {
      const data = await adminService.getInventoryItem(productId);
      setDetailData(data);
    } catch (err) {
      setDetailError(err.message || 'Unable to load product inventory details.');
    } finally {
      setDetailLoading(false);
    }
  };

  const openAdjustModal = (product, initialVariantId = '') => {
    setAdjustProduct(product);
    setAdjustVariantId(initialVariantId || '');
    setAdjustType('INCREASE');
    setAdjustQuantity('');
    setAdjustReason('');
    setAdjustValidationError(null);
    setPendingConfirmation(null);
    setSubmitError(null);
  };

  const closeAdjustFlow = () => {
    if (submittingRef.current) return;
    setAdjustProduct(null);
    setPendingConfirmation(null);
    setAdjustValidationError(null);
    setSubmitError(null);
  };

  const selectedVariant = adjustProduct?.variants?.find((v) => v.id === adjustVariantId) || null;
  const activeCurrentStock = adjustProduct
    ? selectedVariant
      ? Number(selectedVariant.stock || 0)
      : Number(adjustProduct.stock || 0)
    : 0;
  const stockPreview = adjustProduct
    ? previewAdjustedStock(activeCurrentStock, adjustType, adjustQuantity)
    : { valid: false, newStock: null, delta: null, error: null };

  const handleReviewAdjustment = (e) => {
    e.preventDefault();
    setAdjustValidationError(null);
    setSubmitError(null);

    if (!adjustProduct) return;
    if (!stockPreview.valid) {
      setAdjustValidationError(stockPreview.error);
      return;
    }

    const trimmedReason = adjustReason.trim();
    if (trimmedReason.length < 3) {
      setAdjustValidationError('Please enter a reason for this adjustment (at least 3 characters).');
      return;
    }
    if (trimmedReason.length > 300) {
      setAdjustValidationError('Adjustment reason must be 300 characters or less.');
      return;
    }

    setPendingConfirmation({
      productId: adjustProduct.id,
      productName: adjustProduct.name,
      sku: adjustProduct.sku,
      variantId: selectedVariant?.id || null,
      targetLabel: selectedVariant
        ? `Variant: ${selectedVariant.name}: ${selectedVariant.value}`
        : 'Base Product Stock',
      currentStock: activeCurrentStock,
      adjustmentType: adjustType,
      quantity: Number(adjustQuantity),
      newStock: stockPreview.newStock,
      delta: stockPreview.delta,
      reason: trimmedReason,
    });
  };

  const handleConfirmAdjustment = async () => {
    if (!pendingConfirmation || submittingRef.current) return;
    submittingRef.current = true;
    setSubmitting(true);
    setSubmitError(null);

    try {
      const res = await adminService.adjustInventory(pendingConfirmation.productId, {
        variantId: pendingConfirmation.variantId,
        adjustmentType: pendingConfirmation.adjustmentType,
        quantity: pendingConfirmation.quantity,
        reason: pendingConfirmation.reason,
      });

      const updatedName = pendingConfirmation.productName;
      const targetDesc = pendingConfirmation.variantId
        ? `${updatedName} (${pendingConfirmation.targetLabel})`
        : updatedName;
      const historyNote =
        res?.data?.historyRecorded === false
          ? ' Stock updated (movement log pending DB migration).'
          : '';

      setFeedback({
        type: 'success',
        message: `Updated ${targetDesc} stock from ${pendingConfirmation.currentStock} to ${pendingConfirmation.newStock}.${historyNote}`,
      });

      submittingRef.current = false;
      setSubmitting(false);
      setAdjustProduct(null);
      setPendingConfirmation(null);

      await loadInventory();
      setHistoryRefreshTick((n) => n + 1);
      onInventoryUpdated?.();

      if (detailTargetId && detailTargetId === pendingConfirmation.productId) {
        openDetailModal(detailTargetId);
      }
    } catch (err) {
      submittingRef.current = false;
      setSubmitting(false);
      setSubmitError(err.message || 'Failed to update inventory stock.');
    }
  };

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    setFilters((prev) => ({ ...prev, search: searchInput.trim(), page: 1 }));
  };

  const handleSummaryCardClick = (status) => {
    setSubView('levels');
    setFilters((prev) => ({
      ...prev,
      stockStatus: prev.stockStatus === status ? '' : status,
      page: 1,
    }));
  };

  const resetAllFilters = () => {
    setSearchInput('');
    setFilters(INITIAL_FILTERS);
  };

  const openProductHistory = (product) => {
    setHistoryProductFilter({ id: product.id, name: product.name, sku: product.sku });
    setSubView('history');
  };

  const hasFilters =
    Boolean(filters.search) ||
    Boolean(filters.categoryId) ||
    Boolean(filters.stockStatus) ||
    filters.sort !== 'updated_desc';

  return (
    <div className="space-y-6">
      {/* Header & View Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-serif text-3xl text-charcoal">Inventory Management</h2>
          <p className="text-xs text-muted mt-1">
            Monitor product and variant stock levels, apply audited adjustments, and track inventory movements.
          </p>
        </div>

        <div className="inline-flex border border-sand bg-surface p-1 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setSubView('levels')}
            className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs uppercase tracking-wider font-medium transition-colors ${
              subView === 'levels'
                ? 'bg-charcoal text-ivory'
                : 'text-charcoal hover:bg-white'
            }`}
          >
            <Boxes className="w-3.5 h-3.5" /> Stock Levels
          </button>
          <button
            type="button"
            onClick={() => setSubView('history')}
            className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs uppercase tracking-wider font-medium transition-colors ${
              subView === 'history'
                ? 'bg-charcoal text-ivory'
                : 'text-charcoal hover:bg-white'
            }`}
          >
            <History className="w-3.5 h-3.5" /> Inventory History
            {summary?.historyTableReady === false && (
              <span className="px-1.5 py-0.5 text-[10px] bg-amber-100 text-amber-800 border border-amber-300">
                Pending Migration
              </span>
            )}
          </button>
        </div>
      </div>

      {/* Operation Feedback Banner */}
      {feedback && (
        <div className="border border-emerald-200 bg-emerald-50 px-4 py-3 flex items-center justify-between gap-3 text-sm text-emerald-900">
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
            <span>{feedback.message}</span>
          </div>
          <button
            type="button"
            aria-label="Dismiss notice"
            onClick={() => setFeedback(null)}
            className="text-emerald-700 hover:text-emerald-950"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Summary KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-surface border border-sand p-5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] uppercase tracking-wider text-muted font-medium">
              Total Products
            </span>
            <Package className="w-4 h-4 text-gold" />
          </div>
          <p className="font-serif text-3xl text-charcoal mt-2 tabular-nums">
            {summary.totalProducts}
          </p>
          <p className="text-xs text-muted mt-1">
            {summary.inStockProducts} healthy · {summary.totalVariants} variants
          </p>
        </div>

        <div className="bg-surface border border-sand p-5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] uppercase tracking-wider text-muted font-medium">
              Total Available Stock
            </span>
            <Layers className="w-4 h-4 text-gold" />
          </div>
          <p className="font-serif text-3xl text-charcoal mt-2 tabular-nums">
            {summary.totalAvailableStock}
          </p>
          <p className="text-xs text-muted mt-1">
            Plus {summary.totalVariantStock} variant units tracked
          </p>
        </div>

        <button
          type="button"
          onClick={() => handleSummaryCardClick('LOW_STOCK')}
          className={`text-left bg-surface border p-5 transition-colors ${
            filters.stockStatus === 'LOW_STOCK' && subView === 'levels'
              ? 'border-amber-500 ring-1 ring-amber-400/50'
              : 'border-sand hover:border-amber-400'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] uppercase tracking-wider text-muted font-medium">
              Low Stock Products
            </span>
            <AlertTriangle className="w-4 h-4 text-amber-600" />
          </div>
          <p className="font-serif text-3xl text-amber-700 mt-2 tabular-nums">
            {summary.lowStockProducts}
          </p>
          <p className="text-xs text-muted mt-1">
            1–{summary.lowStockThreshold || 10} units left · click to filter
          </p>
        </button>

        <button
          type="button"
          onClick={() => handleSummaryCardClick('OUT_OF_STOCK')}
          className={`text-left bg-surface border p-5 transition-colors ${
            filters.stockStatus === 'OUT_OF_STOCK' && subView === 'levels'
              ? 'border-crimson ring-1 ring-crimson/40'
              : 'border-sand hover:border-crimson/70'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] uppercase tracking-wider text-muted font-medium">
              Out of Stock Products
            </span>
            <PackageX className="w-4 h-4 text-crimson" />
          </div>
          <p className="font-serif text-3xl text-crimson mt-2 tabular-nums">
            {summary.outOfStockProducts}
          </p>
          <p className="text-xs text-muted mt-1">0 units available · click to filter</p>
        </button>
      </div>

      {subView === 'history' ? (
        <AdminInventoryHistorySection
          refreshTrigger={historyRefreshTick}
          productFilter={historyProductFilter}
          onClearProductFilter={() => setHistoryProductFilter(null)}
        />
      ) : (
        <div className="space-y-4">
          {/* Search & Filters */}
          <div className="bg-surface border border-sand p-4 space-y-3">
            <div className="flex flex-col lg:flex-row gap-3">
              <form onSubmit={handleSearchSubmit} className="flex-1 flex gap-2">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchInput}
                    onChange={(e) => setSearchInput(e.target.value)}
                    placeholder="Search by product name or SKU..."
                    className="w-full border border-sand bg-white pl-9 pr-3 py-2 text-sm focus:outline-none focus:border-gold"
                  />
                </div>
                <button
                  type="submit"
                  className="px-4 py-2 bg-charcoal text-ivory text-xs uppercase tracking-wider hover:bg-graphite transition-colors"
                >
                  Search
                </button>
              </form>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <select
                  aria-label="Filter by category"
                  value={filters.categoryId}
                  onChange={(e) =>
                    setFilters((prev) => ({ ...prev, categoryId: e.target.value, page: 1 }))
                  }
                  className="border border-sand bg-white px-3 py-2 text-xs focus:outline-none focus:border-gold"
                >
                  <option value="">All Categories</option>
                  {categories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.name}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Filter by stock status"
                  value={filters.stockStatus}
                  onChange={(e) =>
                    setFilters((prev) => ({ ...prev, stockStatus: e.target.value, page: 1 }))
                  }
                  className="border border-sand bg-white px-3 py-2 text-xs focus:outline-none focus:border-gold"
                >
                  <option value="">All Stock Statuses</option>
                  <option value="IN_STOCK">In Stock (&gt; {summary.lowStockThreshold || 10})</option>
                  <option value="LOW_STOCK">Low Stock (1–{summary.lowStockThreshold || 10})</option>
                  <option value="OUT_OF_STOCK">Out of Stock (0)</option>
                </select>

                <select
                  aria-label="Sort inventory"
                  value={filters.sort}
                  onChange={(e) =>
                    setFilters((prev) => ({ ...prev, sort: e.target.value, page: 1 }))
                  }
                  className="border border-sand bg-white px-3 py-2 text-xs focus:outline-none focus:border-gold"
                >
                  <option value="updated_desc">Sort: Last Updated</option>
                  <option value="stock_asc">Sort: Lowest Stock First</option>
                  <option value="stock_desc">Sort: Highest Stock First</option>
                  <option value="name_asc">Sort: Product Name (A–Z)</option>
                  <option value="created_desc">Sort: Newest Products</option>
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-sand/60 text-xs text-muted">
              <span>
                Showing {items.length} of {pagination.total} products
              </span>
              <div className="flex items-center gap-3">
                {hasFilters && (
                  <button
                    type="button"
                    onClick={resetAllFilters}
                    className="underline hover:text-charcoal"
                  >
                    Reset Filters
                  </button>
                )}
                <button
                  type="button"
                  onClick={loadInventory}
                  disabled={loading}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 border border-sand bg-white hover:border-charcoal text-charcoal disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                  Refresh
                </button>
              </div>
            </div>
          </div>

          {error && <ErrorMessage message={error} onRetry={loadInventory} />}

          {loading ? (
            <LoadingSpinner label="Loading product inventory..." />
          ) : items.length === 0 ? (
            <div className="bg-surface border border-sand p-10 text-center space-y-2">
              <Boxes className="w-8 h-8 text-muted mx-auto" />
              <p className="font-serif text-xl text-charcoal">No Products Match Your Filters</p>
              <p className="text-xs text-muted">
                Try clearing search or changing the stock status and category filters.
              </p>
            </div>
          ) : (
            <>
              {/* Desktop Inventory Table */}
              <div className="hidden lg:block bg-surface border border-sand overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-white border-b border-sand text-[11px] uppercase tracking-wider text-muted">
                    <tr>
                      <th className="py-3 px-4 font-semibold">Product</th>
                      <th className="py-3 px-4 font-semibold">SKU &amp; Category</th>
                      <th className="py-3 px-4 font-semibold">Product Stock</th>
                      <th className="py-3 px-4 font-semibold">Variant Stock</th>
                      <th className="py-3 px-4 font-semibold">Last Updated</th>
                      <th className="py-3 px-4 font-semibold text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-sand">
                    {items.map((item) => {
                      const variants = item.variants || [];
                      const isExpanded = Boolean(expandedVariantRows[item.id]);
                      const visibleVariants = isExpanded ? variants : variants.slice(0, 2);

                      return (
                        <tr key={item.id} className="hover:bg-white/60 transition-colors align-top">
                          <td className="py-4 px-4">
                            <div className="flex items-center gap-3">
                              {item.primaryImageUrl ? (
                                <img
                                  src={item.primaryImageUrl}
                                  alt={item.primaryImageAlt || item.name}
                                  className="w-12 h-12 object-cover border border-sand shrink-0 bg-white"
                                />
                              ) : (
                                <div className="w-12 h-12 border border-sand bg-white flex items-center justify-center shrink-0">
                                  <ImageOff className="w-4 h-4 text-muted" />
                                </div>
                              )}
                              <div>
                                <p className="font-medium text-charcoal leading-snug">
                                  {item.name}
                                </p>
                                {!item.isActive && (
                                  <span className="inline-block mt-1 px-1.5 py-0.5 text-[10px] uppercase tracking-wider bg-stone-200 text-charcoal">
                                    Inactive
                                  </span>
                                )}
                              </div>
                            </div>
                          </td>

                          <td className="py-4 px-4">
                            <p className="font-mono text-xs text-charcoal">{item.sku}</p>
                            <p className="text-xs text-muted mt-0.5">
                              {item.category?.name || 'Uncategorized'}
                            </p>
                          </td>

                          <td className="py-4 px-4 whitespace-nowrap">
                            <div className="space-y-1.5">
                              <p className="text-lg font-semibold text-charcoal tabular-nums">
                                {item.stock}{' '}
                                <span className="text-xs font-normal text-muted">units</span>
                              </p>
                              <StockStatusBadge status={item.stockStatus} />
                            </div>
                          </td>

                          <td className="py-4 px-4 min-w-[230px]">
                            {variants.length === 0 ? (
                              <span className="text-xs text-muted">No variants</span>
                            ) : (
                              <div className="space-y-1.5">
                                {visibleVariants.map((variant) => (
                                  <div
                                    key={variant.id}
                                    className="flex items-center justify-between gap-2 bg-white border border-sand/80 px-2.5 py-1 text-xs"
                                  >
                                    <span className="truncate">
                                      <span className="text-muted">{variant.name}:</span>{' '}
                                      <strong className="text-charcoal">{variant.value}</strong>
                                    </span>
                                    <div className="flex items-center gap-2 shrink-0">
                                      <StockStatusBadge
                                        status={variant.stockStatus}
                                        stock={variant.stock}
                                      />
                                      <button
                                        type="button"
                                        onClick={() => openAdjustModal(item, variant.id)}
                                        className="text-[11px] underline text-charcoal hover:text-gold font-medium"
                                      >
                                        Adjust
                                      </button>
                                    </div>
                                  </div>
                                ))}
                                {variants.length > 2 && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setExpandedVariantRows((prev) => ({
                                        ...prev,
                                        [item.id]: !prev[item.id],
                                      }))
                                    }
                                    className="inline-flex items-center gap-1 text-[11px] text-muted hover:text-charcoal underline"
                                  >
                                    {isExpanded ? (
                                      <>
                                        <ChevronUp className="w-3 h-3" /> Show fewer variants
                                      </>
                                    ) : (
                                      <>
                                        <ChevronDown className="w-3 h-3" /> Show all {variants.length}{' '}
                                        variants
                                      </>
                                    )}
                                  </button>
                                )}
                              </div>
                            )}
                          </td>

                          <td className="py-4 px-4 text-xs text-muted whitespace-nowrap">
                            {formatInventoryDateTime(item.updatedAt)}
                          </td>

                          <td className="py-4 px-4 text-right whitespace-nowrap">
                            <div className="inline-flex flex-col items-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => openAdjustModal(item)}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-charcoal text-ivory text-xs uppercase tracking-wider hover:bg-graphite transition-colors"
                              >
                                <SlidersHorizontal className="w-3.5 h-3.5" /> Adjust Stock
                              </button>
                              <div className="flex items-center gap-2 text-[11px]">
                                <button
                                  type="button"
                                  onClick={() => openDetailModal(item.id)}
                                  className="underline text-muted hover:text-charcoal"
                                >
                                  Stock Details
                                </button>
                                <span className="text-sand">·</span>
                                <button
                                  type="button"
                                  onClick={() => openProductHistory(item)}
                                  className="underline text-muted hover:text-charcoal"
                                >
                                  History
                                </button>
                              </div>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Tablet & Mobile Cards */}
              <div className="lg:hidden space-y-3">
                {items.map((item) => {
                  const variants = item.variants || [];
                  return (
                    <div key={item.id} className="bg-surface border border-sand p-4 space-y-3">
                      <div className="flex items-start gap-3">
                        {item.primaryImageUrl ? (
                          <img
                            src={item.primaryImageUrl}
                            alt={item.primaryImageAlt || item.name}
                            className="w-14 h-14 object-cover border border-sand shrink-0 bg-white"
                          />
                        ) : (
                          <div className="w-14 h-14 border border-sand bg-white flex items-center justify-center shrink-0">
                            <ImageOff className="w-4 h-4 text-muted" />
                          </div>
                        )}
                        <div className="flex-1 min-w-0">
                          <p className="font-medium text-charcoal truncate">{item.name}</p>
                          <p className="text-xs font-mono text-muted">{item.sku}</p>
                          <p className="text-xs text-muted">{item.category?.name || 'Uncategorized'}</p>
                        </div>
                        <StockStatusBadge status={item.stockStatus} stock={item.stock} />
                      </div>

                      {variants.length > 0 && (
                        <div className="space-y-1.5 pt-2 border-t border-sand/70">
                          <p className="text-[11px] uppercase tracking-wider text-muted font-semibold">
                            Variants ({variants.length})
                          </p>
                          {variants.map((variant) => (
                            <div
                              key={variant.id}
                              className="flex items-center justify-between gap-2 bg-white border border-sand px-2.5 py-1.5 text-xs"
                            >
                              <span>
                                {variant.name}: <strong>{variant.value}</strong>
                              </span>
                              <div className="flex items-center gap-2">
                                <StockStatusBadge
                                  status={variant.stockStatus}
                                  stock={variant.stock}
                                />
                                <button
                                  type="button"
                                  onClick={() => openAdjustModal(item, variant.id)}
                                  className="underline text-charcoal font-medium"
                                >
                                  Adjust
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-sand/70">
                        <span className="text-[11px] text-muted">
                          Updated {formatInventoryDateTime(item.updatedAt)}
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => openDetailModal(item.id)}
                            className="px-2.5 py-1.5 border border-sand bg-white text-xs text-charcoal"
                          >
                            Details
                          </button>
                          <button
                            type="button"
                            onClick={() => openAdjustModal(item)}
                            className="px-3 py-1.5 bg-charcoal text-ivory text-xs uppercase tracking-wider hover:bg-graphite transition-colors"
                          >
                            Adjust Stock
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Pagination */}
              {pagination.totalPages > 1 && (
                <div className="flex items-center justify-between bg-surface border border-sand px-4 py-3 text-xs">
                  <span className="text-muted">
                    Page {pagination.page} of {pagination.totalPages} ({pagination.total} products)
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
      )}

      {/* Product Stock Detail Drawer / Modal */}
      {detailTargetId && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Product Inventory Details"
          className="fixed inset-0 z-40 bg-charcoal/50 flex items-center justify-center p-4"
        >
          <div className="bg-surface border border-sand w-full max-w-2xl max-h-[88vh] overflow-y-auto p-6 space-y-5">
            <div className="flex items-start justify-between gap-4 border-b border-sand pb-3">
              <div>
                <p className="text-[11px] uppercase tracking-widest text-muted">
                  Inventory Item Inspection
                </p>
                <h3 className="font-serif text-2xl text-charcoal mt-0.5">
                  {detailData?.product?.name || 'Loading...'}
                </h3>
              </div>
              <button
                type="button"
                aria-label="Close details"
                onClick={() => setDetailTargetId(null)}
                className="p-1 text-muted hover:text-charcoal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {detailLoading ? (
              <LoadingSpinner label="Loading product inventory details..." />
            ) : detailError ? (
              <ErrorMessage message={detailError} onRetry={() => openDetailModal(detailTargetId)} />
            ) : detailData?.product ? (
              <div className="space-y-5">
                <div className="bg-white border border-sand p-4 flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <p className="text-xs font-mono text-muted">SKU: {detailData.product.sku}</p>
                    <p className="text-sm mt-1">
                      Base Product Stock:{' '}
                      <strong className="text-lg tabular-nums">{detailData.product.stock}</strong>{' '}
                      units
                    </p>
                    <p className="text-[11px] text-muted mt-0.5">
                      Last updated {formatInventoryDateTime(detailData.product.updatedAt)}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <StockStatusBadge status={detailData.product.stockStatus} />
                    <button
                      type="button"
                      onClick={() => openAdjustModal(detailData.product)}
                      className="px-3 py-1.5 bg-charcoal text-ivory text-xs uppercase tracking-wider hover:bg-graphite transition-colors"
                    >
                      Adjust Base Stock
                    </button>
                  </div>
                </div>

                {detailData.product.variants?.length > 0 && (
                  <div className="space-y-2">
                    <h4 className="text-xs uppercase tracking-wider font-semibold text-muted">
                      Variant Stock Breakdown ({detailData.product.variants.length})
                    </h4>
                    <div className="divide-y divide-sand bg-white border border-sand">
                      {detailData.product.variants.map((variant) => (
                        <div
                          key={variant.id}
                          className="flex items-center justify-between gap-3 px-4 py-2.5 text-xs"
                        >
                          <div>
                            <span className="text-muted">{variant.name}:</span>{' '}
                            <strong className="text-charcoal">{variant.value}</strong>
                          </div>
                          <div className="flex items-center gap-3">
                            <StockStatusBadge status={variant.stockStatus} stock={variant.stock} />
                            <button
                              type="button"
                              onClick={() => openAdjustModal(detailData.product, variant.id)}
                              className="px-2.5 py-1 border border-sand hover:border-charcoal text-charcoal font-medium"
                            >
                              Adjust
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs uppercase tracking-wider font-semibold text-muted">
                      Recent Stock Movements
                    </h4>
                    <button
                      type="button"
                      onClick={() => {
                        openProductHistory(detailData.product);
                        setDetailTargetId(null);
                      }}
                      className="text-xs underline text-charcoal hover:text-gold"
                    >
                      Open Full History Filter
                    </button>
                  </div>

                  {!detailData.historyTableReady ? (
                    <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 px-3 py-2.5">
                      Movement history table is pending migration on Neon PostgreSQL.
                    </p>
                  ) : detailData.movements?.length === 0 ? (
                    <p className="text-xs text-muted bg-white border border-sand px-3 py-4 text-center">
                      No movements recorded yet for this product.
                    </p>
                  ) : (
                    <div className="divide-y divide-sand bg-white border border-sand">
                      {detailData.movements.map((mv) => {
                        const meta = MOVEMENT_TYPE_META[mv.movementType] || {
                          label: mv.movementType,
                          badgeClass: 'bg-stone-100 text-charcoal border-sand',
                        };
                        return (
                          <div key={mv.id} className="px-3.5 py-2.5 text-xs space-y-1">
                            <div className="flex items-center justify-between gap-2">
                              <span className={`px-2 py-0.5 text-[10px] border ${meta.badgeClass}`}>
                                {meta.label}
                              </span>
                              <span className="tabular-nums font-semibold">
                                {mv.previousStock} → {mv.newStock} (
                                {mv.quantityDelta > 0 ? `+${mv.quantityDelta}` : mv.quantityDelta})
                              </span>
                            </div>
                            <p className="text-charcoal">
                              {mv.variantLabel ? `[${mv.variantLabel}] ` : ''}
                              {mv.reason}
                            </p>
                            <p className="text-[11px] text-muted">
                              {mv.performedByName || mv.performedByEmail || 'System'} ·{' '}
                              {formatInventoryDateTime(mv.createdAt)}
                            </p>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            ) : null}
          </div>
        </div>
      )}

      {/* Adjust Stock Form Modal */}
      {adjustProduct && !pendingConfirmation && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Adjust Product Stock"
          className="fixed inset-0 z-50 bg-charcoal/50 flex items-center justify-center p-4"
        >
          <form
            onSubmit={handleReviewAdjustment}
            className="bg-surface border border-sand w-full max-w-lg max-h-[90vh] overflow-y-auto p-6 space-y-5"
          >
            <div className="flex items-start justify-between gap-4 border-b border-sand pb-3">
              <div>
                <p className="text-[11px] uppercase tracking-widest text-muted">Stock Adjustment</p>
                <h3 className="font-serif text-2xl text-charcoal mt-0.5">{adjustProduct.name}</h3>
                <p className="text-xs font-mono text-muted">{adjustProduct.sku}</p>
              </div>
              <button
                type="button"
                aria-label="Close adjustment modal"
                onClick={closeAdjustFlow}
                className="p-1 text-muted hover:text-charcoal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {adjustProduct.variants?.length > 0 && (
              <div>
                <label className="block text-xs uppercase tracking-wider font-medium text-charcoal mb-1.5">
                  Stock Target
                </label>
                <select
                  value={adjustVariantId}
                  onChange={(e) => {
                    setAdjustVariantId(e.target.value);
                    setAdjustValidationError(null);
                  }}
                  className="w-full border border-sand bg-white px-3 py-2 text-sm focus:outline-none focus:border-gold"
                >
                  <option value="">Base Product Stock ({adjustProduct.stock} units)</option>
                  {adjustProduct.variants.map((variant) => (
                    <option key={variant.id} value={variant.id}>
                      Variant — {variant.name}: {variant.value} ({variant.stock} units)
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="bg-white border border-sand px-4 py-3 flex items-center justify-between">
              <span className="text-xs uppercase tracking-wider text-muted">Current Stock</span>
              <div className="flex items-center gap-2">
                <span className="text-xl font-semibold text-charcoal tabular-nums">
                  {activeCurrentStock} units
                </span>
                <StockStatusBadge
                  status={deriveStockStatus(activeCurrentStock, summary.lowStockThreshold || 10)}
                />
              </div>
            </div>

            <div>
              <label className="block text-xs uppercase tracking-wider font-medium text-charcoal mb-1.5">
                Adjustment Type
              </label>
              <div className="grid grid-cols-3 gap-2">
                {Object.entries(ADJUSTMENT_TYPE_META).map(([key, meta]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => {
                      setAdjustType(key);
                      setAdjustValidationError(null);
                    }}
                    className={`px-3 py-2 border text-xs font-medium transition-colors ${
                      adjustType === key
                        ? 'bg-charcoal text-ivory border-charcoal'
                        : 'bg-white text-charcoal border-sand hover:border-charcoal'
                    }`}
                  >
                    {meta.shortLabel}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label
                htmlFor="inventory-adjust-quantity"
                className="block text-xs uppercase tracking-wider font-medium text-charcoal mb-1.5"
              >
                {adjustType === 'SET' ? 'Exact New Stock Quantity' : 'Adjustment Quantity'}
              </label>
              <input
                id="inventory-adjust-quantity"
                type="number"
                min={adjustType === 'SET' ? 0 : 1}
                step={1}
                required
                value={adjustQuantity}
                onChange={(e) => {
                  setAdjustQuantity(e.target.value);
                  setAdjustValidationError(null);
                }}
                placeholder={adjustType === 'SET' ? 'Enter exact stock count (e.g. 25)' : 'Enter whole number'}
                className="w-full border border-sand bg-white px-3 py-2 text-sm tabular-nums focus:outline-none focus:border-gold"
              />
              {adjustQuantity !== '' && (
                <div className="mt-2 text-xs">
                  {stockPreview.valid ? (
                    <p className="text-charcoal">
                      Resulting Stock:{' '}
                      <strong className="tabular-nums">{stockPreview.newStock} units</strong>{' '}
                      <span className="text-muted">
                        ({stockPreview.delta >= 0 ? `+${stockPreview.delta}` : stockPreview.delta})
                      </span>
                    </p>
                  ) : (
                    <p className="text-crimson">{stockPreview.error}</p>
                  )}
                </div>
              )}
            </div>

            <div>
              <label
                htmlFor="inventory-adjust-reason"
                className="block text-xs uppercase tracking-wider font-medium text-charcoal mb-1.5"
              >
                Reason for Adjustment *
              </label>
              <div className="flex flex-wrap gap-1.5 mb-2">
                {ADJUSTMENT_REASON_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => {
                      setAdjustReason(preset);
                      setAdjustValidationError(null);
                    }}
                    className="px-2 py-1 text-[11px] bg-white border border-sand hover:border-charcoal text-muted hover:text-charcoal"
                  >
                    {preset}
                  </button>
                ))}
              </div>
              <textarea
                id="inventory-adjust-reason"
                rows={2}
                required
                maxLength={300}
                value={adjustReason}
                onChange={(e) => {
                  setAdjustReason(e.target.value);
                  setAdjustValidationError(null);
                }}
                placeholder="Explain why stock is being changed (min 3 characters)..."
                className="w-full border border-sand bg-white px-3 py-2 text-sm focus:outline-none focus:border-gold"
              />
            </div>

            {adjustValidationError && (
              <div className="border border-crimson/30 bg-red-50/70 px-3 py-2 text-xs text-crimson">
                {adjustValidationError}
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-sand">
              <button
                type="button"
                onClick={closeAdjustFlow}
                className="px-4 py-2 border border-sand bg-white text-xs uppercase tracking-wider hover:border-charcoal"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2 bg-charcoal text-ivory text-xs uppercase tracking-wider hover:bg-graphite transition-colors"
              >
                Review Adjustment
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Explicit Confirmation Modal */}
      {pendingConfirmation && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Confirm Inventory Adjustment"
          className="fixed inset-0 z-50 bg-charcoal/60 flex items-center justify-center p-4"
        >
          <div className="bg-surface border border-sand w-full max-w-md p-6 space-y-5">
            <div className="border-b border-sand pb-3">
              <p className="text-[11px] uppercase tracking-widest text-muted">
                Confirmation Required
              </p>
              <h3 className="font-serif text-2xl text-charcoal mt-0.5">
                Confirm Stock Adjustment
              </h3>
            </div>

            <dl className="bg-white border border-sand divide-y divide-sand text-sm">
              <div className="px-4 py-2.5 flex justify-between gap-4">
                <dt className="text-xs uppercase tracking-wider text-muted">Product</dt>
                <dd className="font-medium text-charcoal text-right">
                  {pendingConfirmation.productName}
                  <span className="block text-[11px] font-mono text-muted">
                    {pendingConfirmation.sku}
                  </span>
                </dd>
              </div>
              <div className="px-4 py-2.5 flex justify-between gap-4">
                <dt className="text-xs uppercase tracking-wider text-muted">Target</dt>
                <dd className="text-charcoal text-right">{pendingConfirmation.targetLabel}</dd>
              </div>
              <div className="px-4 py-2.5 flex justify-between gap-4">
                <dt className="text-xs uppercase tracking-wider text-muted">Current Stock</dt>
                <dd className="tabular-nums font-medium text-charcoal">
                  {pendingConfirmation.currentStock} units
                </dd>
              </div>
              <div className="px-4 py-2.5 flex justify-between gap-4">
                <dt className="text-xs uppercase tracking-wider text-muted">Adjustment Type</dt>
                <dd className="text-charcoal">
                  {ADJUSTMENT_TYPE_META[pendingConfirmation.adjustmentType]?.label ||
                    pendingConfirmation.adjustmentType}
                </dd>
              </div>
              <div className="px-4 py-2.5 flex justify-between gap-4">
                <dt className="text-xs uppercase tracking-wider text-muted">Quantity</dt>
                <dd className="tabular-nums font-medium text-charcoal">
                  {pendingConfirmation.quantity}
                </dd>
              </div>
              <div className="px-4 py-3 flex items-center justify-between gap-4 bg-stone-50">
                <dt className="text-xs uppercase tracking-wider font-semibold text-charcoal">
                  New Stock
                </dt>
                <dd className="flex items-center gap-2">
                  <span className="text-base font-bold tabular-nums text-charcoal">
                    {pendingConfirmation.newStock} units
                  </span>
                  <StockStatusBadge
                    status={deriveStockStatus(
                      pendingConfirmation.newStock,
                      summary.lowStockThreshold || 10
                    )}
                  />
                </dd>
              </div>
              <div className="px-4 py-2.5 space-y-1">
                <dt className="text-xs uppercase tracking-wider text-muted">Reason</dt>
                <dd className="text-xs text-charcoal leading-relaxed">
                  {pendingConfirmation.reason}
                </dd>
              </div>
            </dl>

            {submitError && (
              <div className="border border-crimson/30 bg-red-50/70 px-3 py-2 text-xs text-crimson">
                {submitError}
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-sand">
              <button
                type="button"
                disabled={submitting}
                onClick={() => setPendingConfirmation(null)}
                className="px-4 py-2 border border-sand bg-white text-xs uppercase tracking-wider hover:border-charcoal disabled:opacity-50"
              >
                Back to Edit
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={handleConfirmAdjustment}
                className="px-5 py-2 bg-charcoal text-ivory text-xs uppercase tracking-wider hover:bg-graphite transition-colors disabled:opacity-50"
              >
                {submitting ? 'Saving Stock...' : 'Confirm & Save'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
