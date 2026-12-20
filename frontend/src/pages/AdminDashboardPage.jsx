import { useState } from 'react';
import {
  Boxes,
  FolderTree,
  LayoutDashboard,
  Package,
  Plus,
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

const TABS = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'products', label: 'Products', icon: Package },
  { id: 'categories', label: 'Categories', icon: FolderTree },
  { id: 'orders', label: 'Orders', icon: ShoppingCart },
  { id: 'customers', label: 'Customers', icon: Users },
  { id: 'inventory', label: 'Inventory', icon: Boxes },
];

export function AdminDashboardPage() {
  const [tab, setTab] = useState('overview');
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
    () => productService.getAll({ includeInactive: true, limit: 50 }),
    []
  );

  // Category form state
  const [newCat, setNewCat] = useState({ name: '', description: '', image: '' });
  // Product form state
  const [newProd, setNewProd] = useState({
    name: '',
    sku: '',
    price: '',
    discountPrice: '',
    stock: '10',
    categoryId: '',
    description: '',
    imageUrl: '',
  });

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

  const handleCreateProduct = async (e) => {
    e.preventDefault();
    setActionErr('');
    setActionMsg('');
    try {
      await productService.create({
        name: newProd.name,
        sku: newProd.sku,
        price: Number(newProd.price),
        discountPrice: newProd.discountPrice ? Number(newProd.discountPrice) : null,
        stock: Number(newProd.stock || 0),
        categoryId: newProd.categoryId || categories?.[0]?.id,
        description: newProd.description,
        images: newProd.imageUrl ? [{ imageUrl: newProd.imageUrl, isPrimary: true }] : [],
      });
      setNewProd({
        name: '',
        sku: '',
        price: '',
        discountPrice: '',
        stock: '10',
        categoryId: '',
        description: '',
        imageUrl: '',
      });
      setActionMsg('Product created successfully.');
      await Promise.all([refetchProds(), refetchOv()]);
    } catch (err) {
      setActionErr(err.message);
    }
  };

  const handleDeleteProduct = async (id) => {
    setActionErr('');
    setActionMsg('');
    try {
      await productService.remove(id);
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

          <form onSubmit={handleCreateProduct} className="bg-surface border border-sand p-6 space-y-4">
            <h2 className="font-serif text-2xl flex items-center gap-2">
              <Plus className="w-5 h-5 text-gold" /> Add New Product
            </h2>
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <input required placeholder="Product Name" value={newProd.name} onChange={(e) => setNewProd({ ...newProd, name: e.target.value })} className="input-field" />
              <input required placeholder="SKU (e.g. JD-MF-010)" value={newProd.sku} onChange={(e) => setNewProd({ ...newProd, sku: e.target.value })} className="input-field uppercase" />
              <input required type="number" step="0.01" placeholder="Price (INR)" value={newProd.price} onChange={(e) => setNewProd({ ...newProd, price: e.target.value })} className="input-field" />
              <input type="number" step="0.01" placeholder="Discount Price (opt)" value={newProd.discountPrice} onChange={(e) => setNewProd({ ...newProd, discountPrice: e.target.value })} className="input-field" />
            </div>
            <div className="grid sm:grid-cols-3 gap-3">
              <select
                required
                value={newProd.categoryId || categories?.[0]?.id || ''}
                onChange={(e) => setNewProd({ ...newProd, categoryId: e.target.value })}
                className="input-field"
              >
                {(categories || []).map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
              <input required type="number" min="0" placeholder="Stock" value={newProd.stock} onChange={(e) => setNewProd({ ...newProd, stock: e.target.value })} className="input-field" />
              <input placeholder="Primary Image URL (opt)" value={newProd.imageUrl} onChange={(e) => setNewProd({ ...newProd, imageUrl: e.target.value })} className="input-field" />
            </div>
            <textarea required minLength={10} rows={2} placeholder="Product description..." value={newProd.description} onChange={(e) => setNewProd({ ...newProd, description: e.target.value })} className="input-field" />
            <button type="submit" className="btn-primary">Create Product</button>
          </form>

          {prodLoading && <LoadingSpinner />}
          {prodErr && <ErrorMessage message={prodErr} onRetry={refetchProds} />}
          {!prodLoading && (
            <div className="bg-surface border border-sand overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-ivory border-b border-sand uppercase tracking-wider text-muted">
                  <tr>
                    <th className="p-3">Product</th>
                    <th className="p-3">SKU</th>
                    <th className="p-3">Category</th>
                    <th className="p-3">Price</th>
                    <th className="p-3">Stock</th>
                    <th className="p-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-sand/70">
                  {(productsRes?.items || []).map((p) => (
                    <tr key={p.id}>
                      <td className="p-3 font-medium">{p.name}</td>
                      <td className="p-3 font-mono text-muted">{p.sku}</td>
                      <td className="p-3">{p.category?.name}</td>
                      <td className="p-3 tabular-nums">
                        {formatINR(p.discountPrice || p.price)}
                      </td>
                      <td className="p-3 tabular-nums">{p.stock}</td>
                      <td className="p-3 text-right">
                        <button
                          onClick={() => handleDeleteProduct(p.id)}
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

      {/* HONEST PLACEHOLDER TABS */}
      {(tab === 'orders' || tab === 'customers' || tab === 'inventory') && (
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
