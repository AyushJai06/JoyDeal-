import { useEffect, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Eye,
  FilterX,
  RefreshCw,
  Search,
  ShoppingBag,
} from 'lucide-react';
import { adminService } from '../services/adminService';
import { formatINR } from '../services/api';
import { LoadingSpinner } from './LoadingSpinner';
import { ErrorMessage } from './ErrorMessage';
import {
  AdminOrderDetailsPanel,
  ORDER_STATUS_BADGE,
  PAYMENT_STATUS_BADGE,
} from './AdminOrderDetailsPanel';

const ORDER_STATUS_OPTIONS = [
  'PENDING',
  'CONFIRMED',
  'PROCESSING',
  'SHIPPED',
  'DELIVERED',
  'CANCELLED',
];

const PAYMENT_STATUS_OPTIONS = ['PENDING', 'PAID', 'FAILED', 'REFUNDED'];

const INITIAL_FILTERS = {
  search: '',
  orderStatus: '',
  paymentStatus: '',
  paymentMethod: '',
  startDate: '',
  endDate: '',
  sort: 'newest',
  page: 1,
};

export function AdminOrdersManager({ onOrderUpdated }) {
  const [filters, setFilters] = useState(INITIAL_FILTERS);
  const [searchInput, setSearchInput] = useState('');
  const [orders, setOrders] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, limit: 15, total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [selectedOrder, setSelectedOrder] = useState(null);

  const loadOrders = async (activeFilters = filters) => {
    setLoading(true);
    setError('');
    try {
      const params = { page: activeFilters.page, limit: 15, sort: activeFilters.sort };
      if (activeFilters.search.trim()) params.search = activeFilters.search.trim();
      if (activeFilters.orderStatus) params.orderStatus = activeFilters.orderStatus;
      if (activeFilters.paymentStatus) params.paymentStatus = activeFilters.paymentStatus;
      if (activeFilters.paymentMethod) params.paymentMethod = activeFilters.paymentMethod;
      if (activeFilters.startDate) params.startDate = activeFilters.startDate;
      if (activeFilters.endDate) params.endDate = activeFilters.endDate;

      const res = await adminService.getOrders(params);
      setOrders(res.items || []);
      setPagination(res.pagination || { page: 1, limit: 15, total: 0, totalPages: 1 });
    } catch (err) {
      setError(err.message || 'Unable to load orders.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadOrders(filters);
  }, [filters]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    setFilters((prev) => ({ ...prev, search: searchInput, page: 1 }));
  };

  const handleResetFilters = () => {
    setSearchInput('');
    setFilters(INITIAL_FILTERS);
  };

  const handleOrderMutated = async (updatedOrder) => {
    setSelectedOrder(updatedOrder);
    setOrders((prev) =>
      prev.map((row) => (row.id === updatedOrder.id ? updatedOrder : row))
    );
    await loadOrders(filters);
    if (onOrderUpdated) await onOrderUpdated();
  };

  if (selectedOrder) {
    return (
      <AdminOrderDetailsPanel
        orderId={selectedOrder.id}
        initialOrder={selectedOrder}
        onBack={() => setSelectedOrder(null)}
        onOrderUpdated={handleOrderMutated}
      />
    );
  }

  const hasActiveFilters = Boolean(
    filters.search ||
      filters.orderStatus ||
      filters.paymentStatus ||
      filters.paymentMethod ||
      filters.startDate ||
      filters.endDate ||
      filters.sort !== 'newest'
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-serif text-4xl font-medium">Order Management</h1>
          <p className="text-xs text-muted mt-1">
            View customer orders, inspect immutable customization &amp; delivery snapshots, and manage fulfillment or COD settlement.
          </p>
        </div>

        <button
          type="button"
          onClick={() => loadOrders(filters)}
          disabled={loading}
          className="btn-outline py-2 px-3.5 text-xs inline-flex items-center gap-1.5"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh Orders
        </button>
      </div>

      {/* Search & Filters */}
      <div className="bg-surface border border-sand p-4 space-y-4">
        <form onSubmit={handleSearchSubmit} className="flex flex-wrap gap-2.5">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              placeholder="Search by order number, customer name, or email..."
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              className="input-field pl-9 text-xs"
            />
          </div>
          <button type="submit" className="btn-primary py-2 px-5 text-xs">
            Search
          </button>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={handleResetFilters}
              className="btn-outline py-2 px-4 text-xs inline-flex items-center gap-1.5"
            >
              <FilterX className="w-3.5 h-3.5" /> Reset
            </button>
          )}
        </form>

        <div className="grid sm:grid-cols-2 lg:grid-cols-6 gap-3 text-xs">
          <div>
            <label className="field-label">Order Status</label>
            <select
              value={filters.orderStatus}
              onChange={(e) =>
                setFilters((prev) => ({ ...prev, orderStatus: e.target.value, page: 1 }))
              }
              className="input-field text-xs"
            >
              <option value="">All Statuses</option>
              {ORDER_STATUS_OPTIONS.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="field-label">Payment Status</label>
            <select
              value={filters.paymentStatus}
              onChange={(e) =>
                setFilters((prev) => ({ ...prev, paymentStatus: e.target.value, page: 1 }))
              }
              className="input-field text-xs"
            >
              <option value="">All Payments</option>
              {PAYMENT_STATUS_OPTIONS.map((ps) => (
                <option key={ps} value={ps}>
                  {ps}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="field-label">Method</label>
            <select
              value={filters.paymentMethod}
              onChange={(e) =>
                setFilters((prev) => ({ ...prev, paymentMethod: e.target.value, page: 1 }))
              }
              className="input-field text-xs"
            >
              <option value="">All Methods</option>
              <option value="COD">COD</option>
              <option value="ONLINE">ONLINE</option>
            </select>
          </div>

          <div>
            <label className="field-label">From Date</label>
            <input
              type="date"
              value={filters.startDate}
              onChange={(e) =>
                setFilters((prev) => ({ ...prev, startDate: e.target.value, page: 1 }))
              }
              className="input-field text-xs"
            />
          </div>

          <div>
            <label className="field-label">To Date</label>
            <input
              type="date"
              value={filters.endDate}
              onChange={(e) =>
                setFilters((prev) => ({ ...prev, endDate: e.target.value, page: 1 }))
              }
              className="input-field text-xs"
            />
          </div>

          <div>
            <label className="field-label">Sort</label>
            <select
              value={filters.sort}
              onChange={(e) =>
                setFilters((prev) => ({ ...prev, sort: e.target.value, page: 1 }))
              }
              className="input-field text-xs"
            >
              <option value="newest">Newest First</option>
              <option value="oldest">Oldest First</option>
              <option value="total_desc">Highest Total</option>
              <option value="total_asc">Lowest Total</option>
            </select>
          </div>
        </div>
      </div>

      {error && <ErrorMessage message={error} onRetry={() => loadOrders(filters)} />}

      {loading ? (
        <LoadingSpinner label="Loading orders from PostgreSQL..." />
      ) : orders.length === 0 ? (
        <div className="bg-surface border border-sand py-14 px-6 text-center space-y-3">
          <ShoppingBag className="w-9 h-9 text-gold mx-auto" />
          <h2 className="font-serif text-3xl text-charcoal">
            {hasActiveFilters ? 'No matching orders found' : 'No customer orders yet'}
          </h2>
          <p className="text-xs text-muted max-w-md mx-auto">
            {hasActiveFilters
              ? 'Try clearing or widening your search and date range filters.'
              : 'Orders placed on Joydeal.store will appear here for fulfillment and COD tracking.'}
          </p>
          {hasActiveFilters && (
            <button type="button" onClick={handleResetFilters} className="btn-outline py-2 px-4 text-xs">
              Reset Filters
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {/* Desktop & Tablet Table */}
          <div className="bg-surface border border-sand overflow-x-auto hidden md:block">
            <table className="w-full text-xs text-left">
              <thead className="bg-ivory border-b border-sand uppercase tracking-wider text-muted">
                <tr>
                  <th className="p-3">Order #</th>
                  <th className="p-3">Customer</th>
                  <th className="p-3">Date</th>
                  <th className="p-3">Items</th>
                  <th className="p-3">Total</th>
                  <th className="p-3">Payment</th>
                  <th className="p-3">Order Status</th>
                  <th className="p-3 text-right">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-sand/70">
                {orders.map((order) => (
                  <tr key={order.id} className="hover:bg-ivory/60 transition-colors">
                    <td className="p-3 font-mono font-semibold text-charcoal whitespace-nowrap">
                      {order.orderNumber}
                    </td>
                    <td className="p-3">
                      <p className="font-medium text-charcoal">
                        {order.customer?.name || order.shippingAddress?.fullName || 'Customer'}
                      </p>
                      <p className="text-[11px] text-muted">{order.customer?.email || '—'}</p>
                    </td>
                    <td className="p-3 text-muted whitespace-nowrap">
                      {new Date(order.createdAt).toLocaleDateString()}
                    </td>
                    <td className="p-3 tabular-nums">
                      {order.itemCount} unit{order.itemCount === 1 ? '' : 's'}
                    </td>
                    <td className="p-3 font-semibold tabular-nums whitespace-nowrap">
                      {formatINR(order.totalAmount)}
                    </td>
                    <td className="p-3 whitespace-nowrap">
                      <div className="flex items-center gap-1.5">
                        <span className="font-semibold text-charcoal">{order.paymentMethod}</span>
                        <span
                          className={`px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider border ${
                            PAYMENT_STATUS_BADGE[order.paymentStatus] ||
                            'bg-sand/40 text-charcoal border-sand'
                          }`}
                        >
                          {order.paymentStatus}
                        </span>
                      </div>
                    </td>
                    <td className="p-3 whitespace-nowrap">
                      <span
                        className={`inline-block px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider border ${
                          ORDER_STATUS_BADGE[order.orderStatus] ||
                          'bg-sand/40 text-charcoal border-sand'
                        }`}
                      >
                        {order.orderStatus}
                      </span>
                    </td>
                    <td className="p-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => setSelectedOrder(order)}
                        className="text-charcoal hover:text-gold-dark font-semibold inline-flex items-center gap-1 hover:underline"
                      >
                        <Eye className="w-3.5 h-3.5" /> View
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile Responsive Cards */}
          <div className="space-y-3 md:hidden">
            {orders.map((order) => (
              <article key={order.id} className="bg-surface border border-sand p-4 space-y-3 text-xs">
                <div className="flex items-start justify-between gap-2 border-b border-sand pb-2">
                  <div>
                    <p className="font-mono font-semibold text-charcoal">{order.orderNumber}</p>
                    <p className="text-[11px] text-muted">
                      {new Date(order.createdAt).toLocaleString()}
                    </p>
                  </div>
                  <span
                    className={`px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider border ${
                      ORDER_STATUS_BADGE[order.orderStatus] || 'bg-sand/40 text-charcoal border-sand'
                    }`}
                  >
                    {order.orderStatus}
                  </span>
                </div>

                <div>
                  <p className="font-medium text-charcoal">
                    {order.customer?.name || order.shippingAddress?.fullName || 'Customer'}
                  </p>
                  <p className="text-[11px] text-muted">{order.customer?.email || '—'}</p>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <div className="space-x-2">
                    <span className="font-semibold tabular-nums">{formatINR(order.totalAmount)}</span>
                    <span className="text-muted">({order.itemCount} items)</span>
                    <span
                      className={`inline-block px-2 py-0.5 text-[10px] font-semibold uppercase border ${
                        PAYMENT_STATUS_BADGE[order.paymentStatus] ||
                        'bg-sand/40 text-charcoal border-sand'
                      }`}
                    >
                      {order.paymentMethod} · {order.paymentStatus}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => setSelectedOrder(order)}
                    className="btn-outline py-1.5 px-3 text-xs inline-flex items-center gap-1"
                  >
                    <Eye className="w-3.5 h-3.5" /> View Details
                  </button>
                </div>
              </article>
            ))}
          </div>

          {/* Pagination */}
          <div className="flex flex-wrap items-center justify-between gap-3 text-xs bg-surface border border-sand px-4 py-3">
            <p className="text-muted">
              Showing page <strong className="text-charcoal">{pagination.page}</strong> of{' '}
              <strong className="text-charcoal">{pagination.totalPages}</strong> ({pagination.total}{' '}
              total order{pagination.total === 1 ? '' : 's'})
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={pagination.page <= 1 || loading}
                onClick={() =>
                  setFilters((prev) => ({ ...prev, page: Math.max(1, prev.page - 1) }))
                }
                className="btn-outline py-1.5 px-3 text-xs inline-flex items-center gap-1 disabled:opacity-40"
              >
                <ChevronLeft className="w-3.5 h-3.5" /> Prev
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
                className="btn-outline py-1.5 px-3 text-xs inline-flex items-center gap-1 disabled:opacity-40"
              >
                Next <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
