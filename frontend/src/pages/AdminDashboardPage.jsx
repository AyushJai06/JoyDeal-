import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Boxes,
  FolderTree,
  LayoutDashboard,
  Package,
  Pencil,
  ShoppingCart,
  Trash2,
  Users,
  Wrench,
} from 'lucide-react';
import { useFetch } from '../hooks/useFetch';
import { adminService } from '../services/adminService';
import { categoryService } from '../services/categoryService';
import { productService } from '../services/productService';
import { formatINR } from '../services/api';
import { LoadingSpinner } from '../components/LoadingSpinner';
import { ErrorMessage } from '../components/ErrorMessage';
import { AdminProductForm } from '../components/AdminProductForm';
import { AdminOrdersManager } from '../components/AdminOrdersManager';
import { AdminInventoryManager } from '../components/AdminInventoryManager';

const TABS = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'products', label: 'Products', icon: Package },
  { id: 'categories', label: 'Categories', icon: FolderTree },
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
    []
  );
  const { data: categories, loading: catLoading, error: catErr, refetch: refetchCats } = useFetch(
    () => categoryService.getAll({ includeInactive: true }),
    []
  );
  const { data: productsRes, loading: prodLoading, error: prodErr, refetch: refetchProds } = useFetch(
    () => adminService.getProducts({ limit: 50 }),
    []
  );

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
      await Promise.all([refetchCats(), refetchOv()]);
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
      await Promise.all([refetchCats(), refetchOv()]);
    } catch (err) {
      setActionErr(err.message);
    }
  };

  const handleProductSaved = async (_savedProduct, wasEditing) => {
    setActionErr('');
    setEditingProduct(null);
    setActionMsg(wasEditing ? 'Product updated successfully.' : 'Product created successfully.');
    await Promise.all([refetchProds(), refetchOv()]);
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
      await Promise.all([refetchProds(), refetchOv()]);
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

          {prodLoading && <LoadingSpinner />}
          {prodErr && <ErrorMessage message={prodErr} onRetry={refetchProds} />}
          {!prodLoading && (
            <div className="bg-surface border border-sand overflow-x-auto">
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
                  {(productsRes?.items || []).map((p) => {
                    const primaryImg =
                      p.images?.find((img) => img.isPrimary)?.imageUrl || p.images?.[0]?.imageUrl;
                    const imageCount = p.images?.length || 0;

                    return (
                      <tr key={p.id} className={editingProduct?.id === p.id ? 'bg-gold-soft/40' : ''}>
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
                          <span
                            className={`inline-block px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${
                              p.isActive
                                ? 'bg-green-50 text-forest border border-forest/20'
                                : 'bg-sand/50 text-muted border border-sand'
                            }`}
                          >
                            {p.isActive ? 'Active' : 'Hidden'}
                          </span>
                        </td>
                        <td className="p-3 text-right space-x-3 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => handleStartEditProduct(p)}
                            className="text-charcoal hover:text-gold-dark hover:underline inline-flex items-center gap-1"
                          >
                            <Pencil className="w-3.5 h-3.5" /> Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteProduct(p)}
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
          )}
        </div>
      )}

      {/* CATEGORIES CRUD */}
      {tab === 'categories' && (
        <div className="space-y-6">
          <h1 className="font-serif text-4xl font-medium">Category Management</h1>
          <form onSubmit={handleCreateCategory} className="bg-surface border border-sand p-6 grid sm:grid-cols-4 gap-3 items-end">
            <input required placeholder="Category Name" value={newCat.name} onChange={(e) => setNewCat({ ...newCat, name: e.target.value })} className="input-field" />
            <input placeholder="Description" value={newCat.description} onChange={(e) => setNewCat({ ...newCat, description: e.target.value })} className="input-field" />
            <input placeholder="Image URL (opt)" value={newCat.image} onChange={(e) => setNewCat({ ...newCat, image: e.target.value })} className="input-field" />
            <button type="submit" className="btn-primary py-2.5">Add Category</button>
          </form>

          {catLoading && <LoadingSpinner />}
          {catErr && <ErrorMessage message={catErr} onRetry={refetchCats} />}
          {!catLoading && (
            <div className="bg-surface border border-sand overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-ivory border-b border-sand uppercase tracking-wider text-muted">
                  <tr>
                    <th className="p-3">Name</th>
                    <th className="p-3">Slug</th>
                    <th className="p-3">Products</th>
                    <th className="p-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-sand/70">
                  {(categories || []).map((c) => (
                    <tr key={c.id}>
                      <td className="p-3 font-medium">{c.name}</td>
                      <td className="p-3 font-mono text-muted">{c.slug}</td>
                      <td className="p-3 tabular-nums">{c._count?.products ?? 0}</td>
                      <td className="p-3 text-right">
                        <button
                          onClick={() => handleDeleteCategory(c.id)}
                          className="text-crimson hover:underline inline-flex items-center gap-1"
                        >
                          <Trash2 className="w-3.5 h-3.5" /> Delete
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ORDERS MANAGEMENT */}
      {tab === 'orders' && <AdminOrdersManager onOrderUpdated={refetchOv} />}

      {/* INVENTORY MANAGEMENT */}
      {tab === 'inventory' && <AdminInventoryManager onInventoryUpdated={refetchOv} />}

      {/* HONEST PLACEHOLDER TABS */}
      {tab === 'customers' && (
        <div className="bg-surface border border-sand p-10 text-center space-y-3">
          <Wrench className="w-8 h-8 text-gold mx-auto" />
          <h2 className="font-serif text-3xl capitalize">{tab} Management</h2>
          <p className="text-sm text-muted max-w-lg mx-auto">
            The backend route group <code>/api/admin/{tab}</code> is protected by <code>ADMIN</code> authorization and intentionally returns <strong>HTTP 501 Not Implemented</strong> until the next phase.
          </p>
        </div>
      )}
    </div>
  );
}
