import { useCallback, useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  IndianRupee,
  Info,
  Mail,
  MapPin,
  Phone,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  ShoppingBag,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { adminService } from '../services/adminService';
import { formatINR } from '../services/api';
import { LoadingSpinner } from './LoadingSpinner';
import { ErrorMessage } from './ErrorMessage';
import { ORDER_STATUS_BADGE, PAYMENT_STATUS_BADGE } from './AdminOrderDetailsPanel';
import { formatInventoryDateTime } from '../utils/inventoryUi';

const INITIAL_FILTERS = {
  search: '',
  status: '',
  orderFilter: '',
  sort: 'newest',
  page: 1,
  limit: 12,
};

function AccountStatusBadge({ isActive }) {
  return isActive ? (
    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 text-[11px] font-medium border bg-emerald-50 text-emerald-700 border-emerald-200">
      <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" />
      Active
    </span>
  ) : (
    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 text-[11px] font-medium border bg-red-50 text-crimson border-crimson/30">
      <span className="w-1.5 h-1.5 rounded-full bg-crimson" />
      Disabled
    </span>
  );
}

export function AdminCustomersManager({ onCustomerUpdated }) {
  const [filters, setFilters] = useState(INITIAL_FILTERS);
  const [searchInput, setSearchInput] = useState('');
  const [items, setItems] = useState([]);
  const [summary, setSummary] = useState({
    totalCustomers: 0,
    activeCustomers: 0,
    inactiveCustomers: 0,
    customersWithOrders: 0,
    totalCustomerOrderValue: 0,
    totalCollectedRevenue: 0,
    lifecycleColumnsReady: true,
    orderValueRuleDescription: '',
    collectedRevenueRuleDescription: '',
  });
  const [pagination, setPagination] = useState({ page: 1, limit: 12, total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [feedback, setFeedback] = useState(null);

  // Customer details modal state
  const [detailId, setDetailId] = useState(null);
  const [detailData, setDetailData] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState(null);

  // Activation/deactivation confirmation dialog state
  const [pendingStatusChange, setPendingStatusChange] = useState(null);
  const [statusReason, setStatusReason] = useState('');
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [statusError, setStatusError] = useState(null);
  const submittingRef = useRef(false);

  const loadCustomers = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = {
        page: filters.page,
        limit: filters.limit,
        sort: filters.sort,
      };
      if (filters.search) params.search = filters.search;
      if (filters.status) params.status = filters.status;
      if (filters.orderFilter) params.orderFilter = filters.orderFilter;

      const res = await adminService.getCustomers(params);
      setItems(Array.isArray(res?.data) ? res.data : []);
      if (res?.summary) {
        setSummary(res.summary);
      }
      setPagination(
        res?.pagination || { page: filters.page, limit: filters.limit, total: 0, totalPages: 1 }
      );
    } catch (err) {
      setError(err.message || 'Unable to load customer records.');
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    loadCustomers();
  }, [loadCustomers]);

  const openCustomerDetails = async (customerId) => {
    setDetailId(customerId);
    setDetailLoading(true);
    setDetailError(null);
    setDetailData(null);
    try {
      const data = await adminService.getCustomer(customerId);
      setDetailData(data);
    } catch (err) {
      setDetailError(err.message || 'Unable to load customer details.');
    } finally {
      setDetailLoading(false);
    }
  };

  const closeDetailsModal = () => {
    if (submittingRef.current) return;
    setDetailId(null);
    setDetailData(null);
    setDetailError(null);
    setPendingStatusChange(null);
    setStatusError(null);
  };

  const openStatusConfirmation = (customer, nextActive) => {
    setStatusError(null);
    setStatusReason('');
    setPendingStatusChange({
      id: customer.id,
      name: customer.name,
      email: customer.email,
      currentIsActive: Boolean(customer.isActive),
      nextIsActive: Boolean(nextActive),
    });
  };

  const handleConfirmStatusChange = async () => {
    if (!pendingStatusChange || submittingRef.current) return;
    submittingRef.current = true;
    setUpdatingStatus(true);
    setStatusError(null);

    try {
      const payload = { isActive: pendingStatusChange.nextIsActive };
      if (statusReason.trim()) payload.reason = statusReason.trim();

      const res = await adminService.updateCustomerStatus(pendingStatusChange.id, payload);
      setFeedback({
        type: 'success',
        message:
          res?.message ||
          `Customer account ${pendingStatusChange.email} ${
            pendingStatusChange.nextIsActive ? 'activated' : 'deactivated'
          }.`,
      });

      submittingRef.current = false;
      setUpdatingStatus(false);
      setPendingStatusChange(null);
      setStatusReason('');

      if (res?.data) {
        setDetailData(res.data);
      } else if (detailId) {
        openCustomerDetails(detailId);
      }

      await loadCustomers();
      onCustomerUpdated?.();
    } catch (err) {
      submittingRef.current = false;
      setUpdatingStatus(false);
      setStatusError(err.message || 'Unable to update customer account status.');
    }
  };

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    setFilters((prev) => ({ ...prev, search: searchInput.trim(), page: 1 }));
  };

  const resetFilters = () => {
    setSearchInput('');
    setFilters(INITIAL_FILTERS);
  };

  const hasActiveFilters =
    Boolean(filters.search) ||
    Boolean(filters.status) ||
    Boolean(filters.orderFilter) ||
    filters.sort !== 'newest';

  return (
    <div className="space-y-6">
      {/* Section Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-serif text-3xl text-charcoal">Customer Management</h2>
          <p className="text-xs text-muted mt-1">
            Inspect registered customer profiles, order history, delivery addresses, and account access.
          </p>
        </div>
        {summary.lifecycleColumnsReady === false && (
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs bg-amber-50 text-amber-900 border border-amber-200 self-start">
            <Info className="w-4 h-4 text-amber-700 shrink-0" />
            Status Migration Pending
          </span>
        )}
      </div>

      {summary.lifecycleColumnsReady === false && (
        <div className="border border-amber-200 bg-amber-50/80 px-4 py-3.5 flex items-start gap-3 text-sm text-amber-900">
          <Info className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="font-semibold">Customer Lifecycle Columns Pending Migration</p>
            <p className="text-xs text-amber-800 leading-relaxed">
              The additive <code>User.isActive</code> and <code>User.lastLoginAt</code> database migration is prepared locally and not yet deployed to production PostgreSQL. Customer profiles, order history, addresses, and revenue stats remain readable, and account toggling will enable automatically after migration.
            </p>
          </div>
        </div>
      )}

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

      {/* 4 KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-surface border border-sand p-5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] uppercase tracking-wider text-muted font-medium">
              Total Customers
            </span>
            <Users className="w-4 h-4 text-gold" />
          </div>
          <p className="font-serif text-3xl text-charcoal mt-2 tabular-nums">
            {summary.totalCustomers}
          </p>
          <p className="text-xs text-muted mt-1">Registered customer accounts</p>
        </div>

        <button
          type="button"
          onClick={() =>
            setFilters((prev) => ({
              ...prev,
              status: prev.status === 'ACTIVE' ? '' : 'ACTIVE',
              page: 1,
            }))
          }
          className={`text-left bg-surface border p-5 transition-colors ${
            filters.status === 'ACTIVE'
              ? 'border-emerald-600 ring-1 ring-emerald-500/30'
              : 'border-sand hover:border-charcoal'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] uppercase tracking-wider text-muted font-medium">
              Active Customers
            </span>
            <UserCheck className="w-4 h-4 text-emerald-700" />
          </div>
          <p className="font-serif text-3xl text-emerald-800 mt-2 tabular-nums">
            {summary.activeCustomers}
          </p>
          <p className="text-xs text-muted mt-1">
            {summary.inactiveCustomers} disabled · click to filter
          </p>
        </button>

        <button
          type="button"
          onClick={() =>
            setFilters((prev) => ({
              ...prev,
              orderFilter: prev.orderFilter === 'WITH_ORDERS' ? '' : 'WITH_ORDERS',
              page: 1,
            }))
          }
          className={`text-left bg-surface border p-5 transition-colors ${
            filters.orderFilter === 'WITH_ORDERS'
              ? 'border-gold ring-1 ring-gold/40'
              : 'border-sand hover:border-gold'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] uppercase tracking-wider text-muted font-medium">
              Customers With Orders
            </span>
            <ShoppingBag className="w-4 h-4 text-gold" />
          </div>
          <p className="font-serif text-3xl text-charcoal mt-2 tabular-nums">
            {summary.customersWithOrders}
          </p>
          <p className="text-xs text-muted mt-1">Placed at least 1 order · click to filter</p>
        </button>

        <div className="bg-surface border border-sand p-5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] uppercase tracking-wider text-muted font-medium">
              Customer Order Value
            </span>
            <IndianRupee className="w-4 h-4 text-gold" />
          </div>
          <p className="font-serif text-3xl text-charcoal mt-2 tabular-nums">
            {formatINR(summary.totalCustomerOrderValue)}
          </p>
          <p className="text-[11px] text-muted mt-1 leading-snug">
            {formatINR(summary.totalCollectedRevenue)} collected (PAID) · excludes cancelled/failed
          </p>
        </div>
      </div>

      {/* Filters & Search Toolbar */}
      <div className="bg-surface border border-sand p-4 space-y-3">
        <div className="flex flex-col lg:flex-row gap-3">
          <form onSubmit={handleSearchSubmit} className="flex-1 flex gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search by customer name, email, or phone..."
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
              aria-label="Filter by account status"
              value={filters.status}
              onChange={(e) =>
                setFilters((prev) => ({ ...prev, status: e.target.value, page: 1 }))
              }
              className="border border-sand bg-white px-3 py-2 text-xs focus:outline-none focus:border-gold"
            >
              <option value="">All Account Statuses</option>
              <option value="ACTIVE">Active Accounts</option>
              <option value="INACTIVE">Disabled Accounts</option>
            </select>

            <select
              aria-label="Filter by order activity"
              value={filters.orderFilter}
              onChange={(e) =>
                setFilters((prev) => ({ ...prev, orderFilter: e.target.value, page: 1 }))
              }
              className="border border-sand bg-white px-3 py-2 text-xs focus:outline-none focus:border-gold"
            >
              <option value="">All Order History</option>
              <option value="WITH_ORDERS">With Orders</option>
              <option value="NO_ORDERS">No Orders Yet</option>
            </select>

            <select
              aria-label="Sort customers"
              value={filters.sort}
              onChange={(e) =>
                setFilters((prev) => ({ ...prev, sort: e.target.value, page: 1 }))
              }
              className="border border-sand bg-white px-3 py-2 text-xs focus:outline-none focus:border-gold"
            >
              <option value="newest">Sort: Newest Registered</option>
              <option value="oldest">Sort: Oldest Registered</option>
              <option value="name_asc">Sort: Name (A–Z)</option>
              <option value="orders_desc">Sort: Most Orders</option>
              <option value="order_value_desc">Sort: Highest Order Value</option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-sand/60 text-xs text-muted">
          <span>
            Showing {items.length} of {pagination.total} customers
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
              onClick={loadCustomers}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 border border-sand bg-white hover:border-charcoal text-charcoal disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          </div>
        </div>
      </div>

      {error && <ErrorMessage message={error} onRetry={loadCustomers} />}

      {loading ? (
        <LoadingSpinner label="Loading customer accounts..." />
      ) : items.length === 0 ? (
        <div className="bg-surface border border-sand p-10 text-center space-y-2">
          <Users className="w-8 h-8 text-muted mx-auto" />
          <p className="font-serif text-xl text-charcoal">No Customer Accounts Found</p>
          <p className="text-xs text-muted">
            Try clearing your search term or switching the status and order filters.
          </p>
        </div>
      ) : (
        <>
          {/* Desktop Table */}
          <div className="hidden lg:block bg-surface border border-sand overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-white border-b border-sand text-[11px] uppercase tracking-wider text-muted">
                <tr>
                  <th className="py-3 px-4 font-semibold">Customer</th>
                  <th className="py-3 px-4 font-semibold">Contact</th>
                  <th className="py-3 px-4 font-semibold">Status</th>
                  <th className="py-3 px-4 font-semibold">Orders &amp; Order Value</th>
                  <th className="py-3 px-4 font-semibold">Registered</th>
                  <th className="py-3 px-4 font-semibold">Last Login</th>
                  <th className="py-3 px-4 font-semibold text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-sand">
                {items.map((cust) => (
                  <tr key={cust.id} className="hover:bg-white/60 transition-colors align-top">
                    <td className="py-4 px-4">
                      <p className="font-medium text-charcoal">{cust.name}</p>
                      <p className="text-[11px] text-muted mt-0.5">
                        {cust.addressCount} saved {cust.addressCount === 1 ? 'address' : 'addresses'}
                      </p>
                    </td>

                    <td className="py-4 px-4 text-xs">
                      <div className="flex items-center gap-1.5 text-charcoal">
                        <Mail className="w-3.5 h-3.5 text-muted shrink-0" />
                        <span>{cust.email}</span>
                      </div>
                      <div className="flex items-center gap-1.5 text-muted mt-1">
                        <Phone className="w-3.5 h-3.5 shrink-0" />
                        <span>{cust.phone || 'Not provided'}</span>
                      </div>
                    </td>

                    <td className="py-4 px-4 whitespace-nowrap">
                      <AccountStatusBadge isActive={cust.isActive} />
                    </td>

                    <td className="py-4 px-4 whitespace-nowrap tabular-nums">
                      <p className="font-semibold text-charcoal">
                        {formatINR(cust.totalOrderValue)}
                      </p>
                      <p className="text-xs text-muted mt-0.5">
                        {cust.orderCount} {cust.orderCount === 1 ? 'order' : 'orders'} ·{' '}
                        {formatINR(cust.collectedRevenue)} paid
                      </p>
                    </td>

                    <td className="py-4 px-4 text-xs text-muted whitespace-nowrap">
                      {formatInventoryDateTime(cust.createdAt)}
                    </td>

                    <td className="py-4 px-4 text-xs text-muted whitespace-nowrap">
                      {cust.lastLoginAt ? formatInventoryDateTime(cust.lastLoginAt) : 'Not recorded'}
                    </td>

                    <td className="py-4 px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => openCustomerDetails(cust.id)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-charcoal text-ivory text-xs uppercase tracking-wider hover:bg-graphite transition-colors"
                      >
                        <Eye className="w-3.5 h-3.5" /> View Details
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile & Tablet Cards */}
          <div className="lg:hidden space-y-3">
            {items.map((cust) => (
              <div key={cust.id} className="bg-surface border border-sand p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-medium text-charcoal truncate">{cust.name}</p>
                    <p className="text-xs text-muted truncate">{cust.email}</p>
                    <p className="text-xs text-muted">{cust.phone || 'No phone number'}</p>
                  </div>
                  <AccountStatusBadge isActive={cust.isActive} />
                </div>

                <div className="grid grid-cols-2 gap-2 bg-white border border-sand px-3 py-2 text-xs tabular-nums">
                  <div>
                    <span className="text-muted block text-[11px]">Orders</span>
                    <strong className="text-charcoal">{cust.orderCount}</strong>
                  </div>
                  <div>
                    <span className="text-muted block text-[11px]">Order Value</span>
                    <strong className="text-charcoal">{formatINR(cust.totalOrderValue)}</strong>
                    <span className="block text-[10px] text-muted">
                      {formatINR(cust.collectedRevenue)} paid
                    </span>
                  </div>
                  <div>
                    <span className="text-muted block text-[11px]">Registered</span>
                    <span className="text-charcoal">{formatInventoryDateTime(cust.createdAt)}</span>
                  </div>
                  <div>
                    <span className="text-muted block text-[11px]">Last Login</span>
                    <span className="text-charcoal">
                      {cust.lastLoginAt ? formatInventoryDateTime(cust.lastLoginAt) : 'Not recorded'}
                    </span>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pt-1">
                  <span className="text-[11px] text-muted">
                    {cust.addressCount} saved {cust.addressCount === 1 ? 'address' : 'addresses'}
                  </span>
                  <button
                    type="button"
                    onClick={() => openCustomerDetails(cust.id)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-charcoal text-ivory text-xs uppercase tracking-wider hover:bg-graphite transition-colors"
                  >
                    <Eye className="w-3.5 h-3.5" /> View Details
                  </button>
                </div>
              </div>
            ))}
          </div>

          {/* Pagination */}
          {pagination.totalPages > 1 && (
            <div className="flex items-center justify-between bg-surface border border-sand px-4 py-3 text-xs">
              <span className="text-muted">
                Page {pagination.page} of {pagination.totalPages} ({pagination.total} customers)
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

      {/* Customer Details Modal */}
      {detailId && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Customer Profile & Order Details"
          className="fixed inset-0 z-40 bg-charcoal/50 flex items-center justify-center p-4"
        >
          <div className="bg-surface border border-sand w-full max-w-3xl max-h-[90vh] overflow-y-auto p-6 space-y-6">
            <div className="flex items-start justify-between gap-4 border-b border-sand pb-3">
              <div>
                <p className="text-[11px] uppercase tracking-widest text-muted">
                  Customer Account Details
                </p>
                <h3 className="font-serif text-2xl text-charcoal mt-0.5">
                  {detailData?.customer?.name || 'Loading customer...'}
                </h3>
                {detailData?.customer?.email && (
                  <p className="text-xs text-muted mt-0.5">{detailData.customer.email}</p>
                )}
              </div>
              <button
                type="button"
                aria-label="Close customer details"
                onClick={closeDetailsModal}
                className="p-1 text-muted hover:text-charcoal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {detailLoading ? (
              <LoadingSpinner label="Loading customer profile and order history..." />
            ) : detailError ? (
              <ErrorMessage message={detailError} onRetry={() => openCustomerDetails(detailId)} />
            ) : detailData?.customer ? (
              <div className="space-y-6">
                {/* Profile & Account Access Control */}
                <div className="bg-white border border-sand p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1.5 text-xs">
                    <div className="flex items-center gap-2">
                      <AccountStatusBadge isActive={detailData.customer.isActive} />
                      <span className="text-muted">Role: {detailData.customer.role}</span>
                    </div>
                    <p className="text-charcoal">
                      <strong>Phone:</strong> {detailData.customer.phone || 'Not provided'}
                    </p>
                    <p className="text-muted">
                      Registered {formatInventoryDateTime(detailData.customer.createdAt)} · Last login:{' '}
                      {detailData.customer.lastLoginAt
                        ? formatInventoryDateTime(detailData.customer.lastLoginAt)
                        : 'Not recorded'}
                    </p>
                  </div>

                  <div className="flex flex-col items-start sm:items-end gap-1.5">
                    {detailData.customer.isActive ? (
                      <button
                        type="button"
                        disabled={!detailData.lifecycleColumnsReady}
                        onClick={() => openStatusConfirmation(detailData.customer, false)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-crimson text-crimson bg-white hover:bg-red-50 text-xs uppercase tracking-wider font-medium disabled:opacity-45"
                      >
                        <ShieldAlert className="w-3.5 h-3.5" /> Deactivate Account
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={!detailData.lifecycleColumnsReady}
                        onClick={() => openStatusConfirmation(detailData.customer, true)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-charcoal text-ivory hover:bg-graphite text-xs uppercase tracking-wider font-medium disabled:opacity-45"
                      >
                        <ShieldCheck className="w-3.5 h-3.5" /> Activate Account
                      </button>
                    )}
                    {!detailData.lifecycleColumnsReady && (
                      <span className="text-[11px] text-amber-800">
                        Available after applying User migration
                      </span>
                    )}
                  </div>
                </div>

                {/* Order Statistics */}
                <div className="grid grid-cols-2 sm:grid-cols-6 gap-3">
                  <div className="bg-white border border-sand p-3">
                    <span className="text-[10px] uppercase tracking-wider text-muted block">
                      Total Orders
                    </span>
                    <strong className="text-lg tabular-nums text-charcoal">
                      {detailData.stats.totalOrders}
                    </strong>
                  </div>
                  <div className="bg-white border border-sand p-3">
                    <span className="text-[10px] uppercase tracking-wider text-muted block">
                      Delivered
                    </span>
                    <strong className="text-lg tabular-nums text-emerald-700">
                      {detailData.stats.completedOrders}
                    </strong>
                  </div>
                  <div className="bg-white border border-sand p-3">
                    <span className="text-[10px] uppercase tracking-wider text-muted block">
                      Cancelled
                    </span>
                    <strong className="text-lg tabular-nums text-crimson">
                      {detailData.stats.cancelledOrders}
                    </strong>
                  </div>
                  <div className="bg-white border border-sand p-3">
                    <span className="text-[10px] uppercase tracking-wider text-muted block">
                      Order Value
                    </span>
                    <strong className="text-lg tabular-nums text-charcoal">
                      {formatINR(detailData.stats.totalOrderValue)}
                    </strong>
                  </div>
                  <div className="bg-white border border-sand p-3">
                    <span className="text-[10px] uppercase tracking-wider text-muted block">
                      Collected (PAID)
                    </span>
                    <strong className="text-lg tabular-nums text-emerald-800">
                      {formatINR(detailData.stats.collectedRevenue)}
                    </strong>
                  </div>
                  <div className="bg-white border border-sand p-3 col-span-2 sm:col-span-1">
                    <span className="text-[10px] uppercase tracking-wider text-muted block">
                      Last Activity
                    </span>
                    <span className="text-xs font-medium text-charcoal">
                      {formatInventoryDateTime(detailData.stats.lastActivityAt)}
                    </span>
                  </div>
                </div>

                {/* Saved Delivery Addresses */}
                <div className="space-y-2">
                  <h4 className="text-xs uppercase tracking-wider font-semibold text-muted flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-gold" />
                    Saved Delivery Addresses ({detailData.addresses.length})
                  </h4>
                  {detailData.addresses.length === 0 ? (
                    <p className="text-xs text-muted bg-white border border-sand p-4 text-center">
                      No saved active delivery addresses for this customer.
                    </p>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {detailData.addresses.map((addr) => (
                        <div key={addr.id} className="bg-white border border-sand p-3 text-xs space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <strong className="text-charcoal">{addr.fullName}</strong>
                            {addr.isDefault && (
                              <span className="px-1.5 py-0.5 text-[10px] uppercase tracking-wider bg-ivory border border-sand text-charcoal">
                                Default
                              </span>
                            )}
                          </div>
                          <p className="text-muted">{addr.phone}</p>
                          <p className="text-charcoal leading-relaxed">
                            {addr.addressLine}, {addr.city}, {addr.state} — {addr.postalCode},{' '}
                            {addr.country}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Order History */}
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="text-xs uppercase tracking-wider font-semibold text-muted">
                      Order History ({detailData.orders.length})
                    </h4>
                    <span className="text-[11px] text-muted">
                      Order Value excludes cancelled, failed &amp; refunded orders; Collected counts PAID orders
                    </span>
                  </div>

                  {detailData.orders.length === 0 ? (
                    <p className="text-xs text-muted bg-white border border-sand p-4 text-center">
                      This customer has not placed any orders yet.
                    </p>
                  ) : (
                    <div className="bg-white border border-sand overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-surface border-b border-sand uppercase tracking-wider text-[10px] text-muted">
                          <tr>
                            <th className="py-2.5 px-3 font-semibold">Order #</th>
                            <th className="py-2.5 px-3 font-semibold">Date</th>
                            <th className="py-2.5 px-3 font-semibold">Items</th>
                            <th className="py-2.5 px-3 font-semibold">Order Status</th>
                            <th className="py-2.5 px-3 font-semibold">Payment</th>
                            <th className="py-2.5 px-3 font-semibold text-right">Total</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-sand">
                          {detailData.orders.map((ord) => {
                            const ordBadge =
                              ORDER_STATUS_BADGE[ord.orderStatus] ||
                              'bg-stone-100 text-charcoal border-sand';
                            const payBadge =
                              PAYMENT_STATUS_BADGE[ord.paymentStatus] ||
                              'bg-stone-100 text-charcoal border-sand';
                            return (
                              <tr key={ord.id}>
                                <td className="py-2.5 px-3 font-mono font-medium text-charcoal whitespace-nowrap">
                                  {ord.orderNumber}
                                </td>
                                <td className="py-2.5 px-3 text-muted whitespace-nowrap">
                                  {formatInventoryDateTime(ord.createdAt)}
                                </td>
                                <td className="py-2.5 px-3 tabular-nums">
                                  {ord.itemCount} {ord.itemCount === 1 ? 'item' : 'items'}
                                </td>
                                <td className="py-2.5 px-3 whitespace-nowrap">
                                  <span className={`px-2 py-0.5 border text-[10px] ${ordBadge}`}>
                                    {ord.orderStatus}
                                  </span>
                                </td>
                                <td className="py-2.5 px-3 whitespace-nowrap">
                                  <span className="text-muted mr-1.5">{ord.paymentMethod}</span>
                                  <span className={`px-2 py-0.5 border text-[10px] ${payBadge}`}>
                                    {ord.paymentStatus}
                                  </span>
                                </td>
                                <td className="py-2.5 px-3 text-right font-semibold tabular-nums whitespace-nowrap">
                                  {formatINR(ord.totalAmount)}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            ) : null}
          </div>
        </div>
      )}

      {/* Confirmation Dialog for Account Status Toggle */}
      {pendingStatusChange && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Confirm Customer Account Status Change"
          className="fixed inset-0 z-50 bg-charcoal/60 flex items-center justify-center p-4"
        >
          <div className="bg-surface border border-sand w-full max-w-md p-6 space-y-4">
            <div className="border-b border-sand pb-3">
              <p className="text-[11px] uppercase tracking-widest text-muted">
                Confirmation Required
              </p>
              <h3 className="font-serif text-2xl text-charcoal mt-0.5">
                {pendingStatusChange.nextIsActive
                  ? 'Activate Customer Account'
                  : 'Deactivate Customer Account'}
              </h3>
            </div>

            <div className="bg-white border border-sand p-4 text-xs space-y-2">
              <p className="text-charcoal">
                <strong>Customer:</strong> {pendingStatusChange.name} ({pendingStatusChange.email})
              </p>
              <p className="text-muted leading-relaxed">
                {pendingStatusChange.nextIsActive
                  ? 'Reactivating restores sign-in and shopping access immediately for this customer.'
                  : 'Deactivating blocks new logins and invalidates existing bearer sessions immediately. Historical orders, payments, and delivery addresses remain fully preserved.'}
              </p>
            </div>

            <div>
              <label
                htmlFor="customer-status-reason"
                className="block text-xs uppercase tracking-wider font-medium text-charcoal mb-1.5"
              >
                Admin Note (Optional)
              </label>
              <input
                id="customer-status-reason"
                type="text"
                maxLength={300}
                value={statusReason}
                onChange={(e) => setStatusReason(e.target.value)}
                placeholder="Optional reason for audit context..."
                className="w-full border border-sand bg-white px-3 py-2 text-sm focus:outline-none focus:border-gold"
              />
            </div>

            {statusError && (
              <div className="border border-crimson/30 bg-red-50/70 px-3 py-2 text-xs text-crimson">
                {statusError}
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-sand">
              <button
                type="button"
                disabled={updatingStatus}
                onClick={() => setPendingStatusChange(null)}
                className="px-4 py-2 border border-sand bg-white text-xs uppercase tracking-wider hover:border-charcoal disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={updatingStatus}
                onClick={handleConfirmStatusChange}
                className={`px-5 py-2 text-ivory text-xs uppercase tracking-wider transition-colors disabled:opacity-50 ${
                  pendingStatusChange.nextIsActive
                    ? 'bg-charcoal hover:bg-graphite'
                    : 'bg-crimson hover:bg-red-800'
                }`}
              >
                {updatingStatus
                  ? 'Updating...'
                  : pendingStatusChange.nextIsActive
                  ? 'Confirm Activation'
                  : 'Confirm Deactivation'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
