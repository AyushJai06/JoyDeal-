import { lazy, Suspense, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Boxes,
  FolderTree,
  Images,
  LayoutDashboard,
  Package,
  ShoppingCart,
  Users,
} from 'lucide-react';
import { useFetch } from '../hooks/useFetch';
import { adminService } from '../services/adminService';
import { categoryService } from '../services/categoryService';
import { productService } from '../services/productService';
import { LoadingSpinner } from '../components/LoadingSpinner';
import { ErrorMessage } from '../components/ErrorMessage';
import { ChunkErrorBoundary } from '../components/ChunkErrorBoundary';

const AdminProductForm = lazy(() =>
  import('../components/AdminProductForm').then((m) => ({ default: m.AdminProductForm }))
);
const AdminProductsManager = lazy(() =>
  import('../components/AdminProductsManager').then((m) => ({ default: m.AdminProductsManager }))
);
const AdminOrdersManager = lazy(() =>
  import('../components/AdminOrdersManager').then((m) => ({ default: m.AdminOrdersManager }))
);
const AdminInventoryManager = lazy(() =>
  import('../components/AdminInventoryManager').then((m) => ({ default: m.AdminInventoryManager }))
);
const AdminCustomersManager = lazy(() =>
  import('../components/AdminCustomersManager').then((m) => ({ default: m.AdminCustomersManager }))
);
const AdminCategoriesManager = lazy(() =>
  import('../components/AdminCategoriesManager').then((m) => ({ default: m.AdminCategoriesManager }))
);
const AdminDisplayPanelManager = lazy(() =>
  import('../components/AdminDisplayPanelManager').then((m) => ({ default: m.AdminDisplayPanelManager }))
);

const TABS = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'products', label: 'Products', icon: Package },
  { id: 'categories', label: 'Categories', icon: FolderTree },
  { id: 'display-panel', label: 'Display Panel', icon: Images },
  { id: 'orders', label: 'Orders', icon: ShoppingCart },
  { id: 'customers', label: 'Customers', icon: Users },
  { id: 'inventory', label: 'Inventory', icon: Boxes },
];

export function AdminDashboardPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialTab = TABS.some((t) => t.id === searchParams.get('tab'))
    ? searchParams.get('tab')
    : 'overview';
  const [tab, setTab] = useState(initialTab);
  const [actionMsg, setActionMsg] = useState('');
  const [actionErr, setActionErr] = useState('');

  const { data: overview, loading: ovLoading, error: ovErr, refetch: refetchOv } = useFetch(
    () => adminService.getOverview(),
    [],
    { enabled: tab === 'overview' }
  );
  const needsCategories =
    tab === 'products' || tab === 'categories' || tab === 'inventory';
  const { data: categories, loading: catLoading, error: catErr, refetch: refetchCats } = useFetch(
    () => categoryService.getAll({ includeInactive: true }),
    [],
    { enabled: needsCategories }
  );
  const [productsRefreshTick, setProductsRefreshTick] = useState(0);

  const refreshOverviewIfActive = () => (tab === 'overview' ? refetchOv() : undefined);

  // Category form state
  const [newCat, setNewCat] = useState({ name: '', description: '', image: '' });
  // Product editing state
  const [editingProduct, setEditingProduct] = useState(null);

  const handleCreateCategory = async (e) => {
    e.preventDefault();
    setActionErr('');
    setActionMsg('');
    try {
      await categoryService.create(newCat);
      setNewCat({ name: '', description: '', image: '' });
      setActionMsg('Category created successfully.');
      await refetchCats();
    } catch (err) {
      setActionErr(err.message);
    }
  };

  const handleDeleteCategory = async (id) => {
    setActionErr('');
    setActionMsg('');
    try {
      await categoryService.remove(id);
      setActionMsg('Category deleted.');
      await refetchCats();
    } catch (err) {
      setActionErr(err.message);
    }
  };

  const handleProductSaved = async (_savedProduct, wasEditing) => {
    setActionErr('');
    setEditingProduct(null);
    setActionMsg(wasEditing ? 'Product updated successfully.' : 'Product created successfully.');
    setProductsRefreshTick((tick) => tick + 1);
    await refetchCats();
  };

  const handleStartEditProduct = (product) => {
    setActionErr('');
    setActionMsg('');
    setEditingProduct(product);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDeleteProduct = async (product) => {
    if (!window.confirm(`Delete "${product.name}" (${product.sku})? This will also remove its uploaded images.`)) {
      return;
    }
    setActionErr('');
    setActionMsg('');
    try {
      await productService.remove(product.id);
      if (editingProduct?.id === product.id) {
        setEditingProduct(null);
      }
      setActionMsg('Product deleted.');
      setProductsRefreshTick((tick) => tick + 1);
      await refetchCats();
    } catch (err) {
      setActionErr(err.message);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-2 border-b border-sand pb-4">
        {TABS.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            onClick={() => {
              setTab(id);
              setSearchParams(id === 'overview' ? {} : { tab: id });
              setActionMsg('');
              setActionErr('');
            }}
            className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold uppercase tracking-wider border transition-colors ${
              tab === id
                ? 'bg-charcoal text-white border-charcoal'
                : 'bg-surface border-sand text-muted hover:border-charcoal'
            }`}
          >
            <Icon className="w-3.5 h-3.5" /> {label}
          </button>
        ))}
      </div>

      {actionMsg && (
        <div className="bg-green-50 border border-forest/30 text-forest px-4 py-3 text-xs font-medium">
          {actionMsg}
        </div>
      )}
      {actionErr && <ErrorMessage message={actionErr} />}

      {/* OVERVIEW */}
      {tab === 'overview' && (
        <div className="space-y-6">
          <h1 className="font-serif text-4xl font-medium">Dashboard Overview</h1>
          {ovLoading && <LoadingSpinner label="Loading metrics from PostgreSQL..." />}
          {ovErr && <ErrorMessage message={ovErr} onRetry={refetchOv} />}
          {overview && (
            <>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                {[
                  { label: 'Total Products', value: overview.totalProducts, sub: `${overview.activeProducts} active` },
                  { label: 'Categories', value: overview.totalCategories, sub: 'Active catalog pillars' },
                  { label: 'Customers', value: overview.totalCustomers, sub: 'Registered accounts' },
                  { label: 'Orders', value: overview.totalOrders, sub: 'Stored in PostgreSQL' },
                ].map((stat) => (
                  <div key={stat.label} className="bg-surface border border-sand p-5">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">{stat.label}</p>
                    <p className="text-3xl font-semibold tabular-nums mt-1">{stat.value}</p>
                    <p className="text-xs text-muted mt-1">{stat.sub}</p>
                  </div>
                ))}
              </div>

              <div className="bg-surface border border-sand p-6 space-y-3">
                <h2 className="font-serif text-2xl">Low Stock Watchlist (≤ 10 units)</h2>
                {overview.lowStockProducts?.length === 0 ? (
                  <p className="text-sm text-muted">All products currently have healthy stock levels.</p>
                ) : (
                  <ul className="divide-y divide-sand text-sm">
                    {overview.lowStockProducts.map((p) => (
                      <li key={p.id} className="py-2 flex justify-between">
                        <span>{p.name} <span className="text-xs text-muted font-mono">({p.sku})</span></span>
                        <span className="font-semibold text-crimson">{p.stock} left</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </>
          )}
        </div>
      )}

      {/* PRODUCTS CRUD */}
      {tab === 'products' && (
        <ChunkErrorBoundary>
          <Suspense fallback={<LoadingSpinner label="Loading product workspace..." />}>
            <div className="space-y-6">
              <h1 className="font-serif text-4xl font-medium">Product Management</h1>

              <AdminProductForm
                categories={categories || []}
                editingProduct={editingProduct}
                onSuccess={handleProductSaved}
                onCancelEdit={() => setEditingProduct(null)}
                onError={(msg) => {
                  setActionMsg('');
                  setActionErr(msg);
                }}
              />

              <AdminProductsManager
                categories={categories || []}
                editingProductId={editingProduct?.id || null}
                refreshTick={productsRefreshTick}
                onEditProduct={handleStartEditProduct}
                onDeleteProduct={handleDeleteProduct}
              />
            </div>
          </Suspense>
        </ChunkErrorBoundary>
      )}

      {/* CATEGORIES CRUD */}
      {tab === 'categories' && (
        <ChunkErrorBoundary>
          <Suspense fallback={<LoadingSpinner label="Loading categories workspace..." />}>
            <AdminCategoriesManager
              categories={categories || []}
              loading={catLoading}
              error={catErr}
              onRetry={refetchCats}
              newCat={newCat}
              onChangeNewCat={setNewCat}
              onCreateCategory={handleCreateCategory}
              onDeleteCategory={handleDeleteCategory}
            />
          </Suspense>
        </ChunkErrorBoundary>
      )}

      {/* HOMEPAGE DISPLAY PANEL */}
      {tab === 'display-panel' && (
        <ChunkErrorBoundary>
          <Suspense fallback={<LoadingSpinner label="Loading display panel..." />}>
            <AdminDisplayPanelManager />
          </Suspense>
        </ChunkErrorBoundary>
      )}

      {/* ORDERS MANAGEMENT */}
      {tab === 'orders' && (
        <ChunkErrorBoundary>
          <Suspense fallback={<LoadingSpinner label="Loading orders workspace..." />}>
            <AdminOrdersManager onOrderUpdated={refreshOverviewIfActive} />
          </Suspense>
        </ChunkErrorBoundary>
      )}

      {/* INVENTORY MANAGEMENT */}
      {tab === 'inventory' && (
        <ChunkErrorBoundary>
          <Suspense fallback={<LoadingSpinner label="Loading inventory workspace..." />}>
            <AdminInventoryManager
              categories={categories}
              onInventoryUpdated={refreshOverviewIfActive}
            />
          </Suspense>
        </ChunkErrorBoundary>
      )}

      {/* CUSTOMERS MANAGEMENT */}
      {tab === 'customers' && (
        <ChunkErrorBoundary>
          <Suspense fallback={<LoadingSpinner label="Loading customers workspace..." />}>
            <AdminCustomersManager onCustomerUpdated={refreshOverviewIfActive} />
          </Suspense>
        </ChunkErrorBoundary>
      )}
    </div>
  );
}
