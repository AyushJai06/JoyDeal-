import { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  ImageOff,
  ImagePlus,
  Loader2,
  PackageOpen,
  Pencil,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react';
import { adminService } from '../services/adminService';
import { categoryService } from '../services/categoryService';
import { formatINR } from '../services/api';
import { optimizeCloudinaryUrl } from '../utils/cloudinaryImage';
import { LoadingSpinner } from './LoadingSpinner';
import { ErrorMessage } from './ErrorMessage';

/**
 * Extracts normalized read-only product display values from a Prisma Product payload.
 */
export function resolveProductDisplayMeta(product) {
  const images = Array.isArray(product?.images) ? product.images : [];
  const primaryImage = images.find((img) => img.isPrimary) || images[0] || null;
  const regularPrice = Number(product?.price || 0);
  const hasDiscountValue =
    product?.discountPrice !== null &&
    product?.discountPrice !== undefined &&
    product?.discountPrice !== '';
  const discountPrice = hasDiscountValue ? Number(product.discountPrice) : null;
  const hasDiscount =
    discountPrice !== null && !Number.isNaN(discountPrice) && discountPrice < regularPrice;
  const sellingPrice = hasDiscount ? discountPrice : regularPrice;
  const stock = Number(product?.stock ?? 0);
  const variantCount = Array.isArray(product?.variants) ? product.variants.length : 0;

  return {
    thumbnailUrl: primaryImage?.imageUrl || '',
    altText: primaryImage?.altText || product?.name || 'Product thumbnail',
    regularPrice,
    sellingPrice,
    hasDiscount,
    stock,
    isActive: product?.isActive !== false,
    variantCount,
  };
}

/**
 * Returns the accurate category product count, preferring the freshly loaded total when available.
 */
export function getCategoryDisplayCount(category, cacheEntry) {
  if (cacheEntry?.status === 'loaded' && typeof cacheEntry.total === 'number') {
    return cacheEntry.total;
  }
  return Number(category?._count?.products ?? 0);
}

/**
 * Fetches all pages of products for a single category using the existing admin products endpoint.
 */
async function fetchAllCategoryProducts(categoryId, fetcher = adminService.getProducts) {
  const firstPage = await fetcher({
    category: categoryId,
    page: 1,
    limit: 50,
    sort: 'name_asc',
  });
  const items = Array.isArray(firstPage?.items) ? [...firstPage.items] : [];
  const totalPages = Number(firstPage?.pagination?.totalPages || 1);

  for (let page = 2; page <= totalPages; page += 1) {
    const nextPage = await fetcher({
      category: categoryId,
      page,
      limit: 50,
      sort: 'name_asc',
    });
    if (Array.isArray(nextPage?.items)) {
      items.push(...nextPage.items);
    }
  }

  const total =
    typeof firstPage?.pagination?.total === 'number'
      ? firstPage.pagination.total
      : items.length;

  return { items, total };
}

function ProductStatusBadge({ isActive }) {
  return isActive ? (
    <span className="inline-flex items-center gap-1.5 px-2 py-0.5 text-[11px] font-medium bg-green-50 text-forest border border-forest/20 whitespace-nowrap">
      <span className="w-1.5 h-1.5 rounded-full bg-forest" />
      Active
    </span>
  ) : (
    <span className="inline-flex items-center gap-1.5 px-2 py-0.5 text-[11px] font-medium bg-red-50/70 text-crimson border border-crimson/20 whitespace-nowrap">
      <span className="w-1.5 h-1.5 rounded-full bg-crimson" />
      Inactive
    </span>
  );
}

function ProductThumbnail({ thumbnailUrl, altText }) {
  if (thumbnailUrl) {
    return (
      <img
        src={optimizeCloudinaryUrl(thumbnailUrl, {
          width: 160,
          height: 160,
          crop: 'fill',
          gravity: 'auto',
        })}
        alt={altText}
        loading="lazy"
        decoding="async"
        className="w-11 h-11 object-cover bg-ivory border border-sand shrink-0"
      />
    );
  }
  return (
    <div
      className="w-11 h-11 bg-ivory border border-sand flex items-center justify-center text-muted shrink-0"
      title="No product image"
    >
      <ImageOff className="w-4 h-4" />
    </div>
  );
}

function stockTextClass(stock) {
  if (stock <= 0) return 'text-crimson font-semibold';
  if (stock <= 10) return 'text-gold-dark font-semibold';
  return 'text-charcoal font-medium';
}

function CategoryProductsDrawerContent({ category, entry, displayCount, onRetry }) {
  if (!entry || entry.status === 'loading') {
    return (
      <div className="bg-surface border border-sand px-4 py-2">
        <LoadingSpinner label={`Loading products in ${category.name}...`} />
      </div>
    );
  }

  if (entry.status === 'error') {
    return (
      <ErrorMessage
        message={entry.error || `Unable to load products for ${category.name}.`}
        onRetry={onRetry}
      />
    );
  }

  const items = entry.items || [];
  if (items.length === 0) {
    return (
      <div className="bg-surface border border-dashed border-sand px-5 py-7 text-center">
        <PackageOpen className="w-6 h-6 text-muted/70 mx-auto mb-2" />
        <p className="text-sm font-medium text-charcoal">No products in this category</p>
        <p className="text-xs text-muted mt-1">
          No catalog products are currently assigned to {category.name}.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">
          Assigned Products ({displayCount})
        </p>
        <span className="text-[11px] text-muted">Read-only product inspection</span>
      </div>

      {/* Desktop / tablet nested table */}
      <div className="hidden md:block bg-surface border border-sand overflow-x-auto">
        <table className="w-full text-xs text-left">
          <thead className="bg-ivory/90 border-b border-sand text-[11px] uppercase tracking-wider text-muted">
            <tr>
              <th className="p-2.5">Product</th>
              <th className="p-2.5">SKU</th>
              <th className="p-2.5">Selling Price</th>
              <th className="p-2.5">Stock</th>
              <th className="p-2.5 text-right">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-sand/60">
            {items.map((product) => {
              const meta = resolveProductDisplayMeta(product);
              return (
                <tr key={product.id} className="hover:bg-ivory/40 transition-colors">
                  <td className="p-2.5">
                    <div className="flex items-center gap-3 min-w-0">
                      <ProductThumbnail thumbnailUrl={meta.thumbnailUrl} altText={meta.altText} />
                      <div className="min-w-0">
                        <p className="font-medium text-charcoal leading-snug">{product.name}</p>
                        {meta.variantCount > 0 && (
                          <p className="text-[11px] text-muted mt-0.5">
                            {meta.variantCount} variant{meta.variantCount === 1 ? '' : 's'}
                          </p>
                        )}
                      </div>
                    </div>
                  </td>
                  <td className="p-2.5 font-mono text-muted whitespace-nowrap">{product.sku}</td>
                  <td className="p-2.5 whitespace-nowrap">
                    <span className="font-medium text-charcoal tabular-nums">
                      {formatINR(meta.sellingPrice)}
                    </span>
                    {meta.hasDiscount && (
                      <span className="ml-1.5 text-[11px] text-muted line-through tabular-nums">
                        {formatINR(meta.regularPrice)}
                      </span>
                    )}
                  </td>
                  <td className={`p-2.5 tabular-nums whitespace-nowrap ${stockTextClass(meta.stock)}`}>
                    {meta.stock}
                  </td>
                  <td className="p-2.5 text-right">
                    <ProductStatusBadge isActive={meta.isActive} />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Mobile stacked product cards */}
      <div className="md:hidden space-y-2.5">
        {items.map((product) => {
          const meta = resolveProductDisplayMeta(product);
          return (
            <div key={product.id} className="bg-surface border border-sand p-3 space-y-2.5">
              <div className="flex items-start justify-between gap-2.5">
                <div className="flex items-center gap-2.5 min-w-0">
                  <ProductThumbnail thumbnailUrl={meta.thumbnailUrl} altText={meta.altText} />
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-charcoal leading-snug break-words">
                      {product.name}
                    </p>
                    <p className="text-[11px] font-mono text-muted mt-0.5 break-all">
                      {product.sku}
                    </p>
                  </div>
                </div>
                <ProductStatusBadge isActive={meta.isActive} />
              </div>

              <div className="grid grid-cols-2 gap-2 pt-2 border-t border-sand/60 text-xs">
                <div>
                  <p className="text-[10px] uppercase tracking-wider text-muted">Selling Price</p>
                  <p className="font-medium text-charcoal tabular-nums mt-0.5">
                    {formatINR(meta.sellingPrice)}
                    {meta.hasDiscount && (
                      <span className="ml-1 text-[11px] text-muted line-through">
                        {formatINR(meta.regularPrice)}
                      </span>
                    )}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-[10px] uppercase tracking-wider text-muted">Available Stock</p>
                  <p className={`tabular-nums mt-0.5 ${stockTextClass(meta.stock)}`}>
                    {meta.stock} unit{meta.stock === 1 ? '' : 's'}
                  </p>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function AdminCategoriesManager({
  categories = [],
  loading = false,
  error = '',
  onRetry,
  newCat,
  onChangeNewCat,
  onCreateCategory,
  onDeleteCategory,
}) {
  const [expandedIds, setExpandedIds] = useState({});
  const [productsByCategory, setProductsByCategory] = useState({});
  const [editingCategory, setEditingCategory] = useState(null);
  const [editError, setEditError] = useState('');
  const [savingCategory, setSavingCategory] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const categoryFileInputRef = useRef(null);

  const mountedRef = useRef(true);
  const inFlightRef = useRef(new Map());
  const cacheRef = useRef({});
  const generationRef = useRef(0);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const loadCategoryProducts = async (categoryId, { force = false } = {}) => {
    const existing = cacheRef.current[categoryId];
    if (!force && existing?.status === 'loaded') {
      return;
    }
    const requestGeneration = generationRef.current;
    if (inFlightRef.current.get(categoryId) === requestGeneration) {
      return;
    }

    inFlightRef.current.set(categoryId, requestGeneration);

    const loadingState = {
      status: 'loading',
      items: existing?.items || [],
      total: existing?.total ?? null,
      error: '',
    };
    cacheRef.current[categoryId] = loadingState;
    setProductsByCategory((prev) => ({ ...prev, [categoryId]: loadingState }));

    try {
      const result = await fetchAllCategoryProducts(categoryId);
      if (!mountedRef.current || requestGeneration !== generationRef.current) {
        return;
      }
      const loadedState = {
        status: 'loaded',
        items: result.items,
        total: result.total,
        error: '',
      };
      cacheRef.current[categoryId] = loadedState;
      setProductsByCategory((prev) => ({ ...prev, [categoryId]: loadedState }));
    } catch (err) {
      if (!mountedRef.current || requestGeneration !== generationRef.current) {
        return;
      }
      const errorState = {
        status: 'error',
        items: [],
        total: null,
        error: err?.message || 'Unable to load category products.',
      };
      cacheRef.current[categoryId] = errorState;
      setProductsByCategory((prev) => ({ ...prev, [categoryId]: errorState }));
    } finally {
      if (inFlightRef.current.get(categoryId) === requestGeneration) {
        inFlightRef.current.delete(categoryId);
      }
    }
  };

  const toggleCategory = (category) => {
    const isCurrentlyExpanded = Boolean(expandedIds[category.id]);
    setExpandedIds((prev) => ({
      ...prev,
      [category.id]: !isCurrentlyExpanded,
    }));

    if (!isCurrentlyExpanded) {
      loadCategoryProducts(category.id);
    }
  };

  const startEditingCategory = (category) => {
    setEditError('');
    setEditingCategory({
      id: category.id,
      name: category.name || '',
      description: category.description || '',
      image: category.image || '',
      isActive: category.isActive !== false,
    });
  };

  const handleCategoryImageUpload = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    const allowed = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/avif']);
    if (!allowed.has(file.type)) {
      setEditError('Category thumbnail must be JPEG, PNG, WebP, or AVIF.');
      return;
    }
    if (file.size === 0 || file.size > 4 * 1024 * 1024) {
      setEditError('Category thumbnail must be 4 MB or smaller.');
      return;
    }

    setEditError('');
    setUploadingImage(true);
    try {
      const uploaded = await adminService.uploadProductImage(file);
      if (editingCategory) {
        setEditingCategory((prev) => ({ ...prev, image: uploaded.imageUrl }));
      } else {
        onChangeNewCat({ ...newCat, image: uploaded.imageUrl });
      }
    } catch (err) {
      setEditError(err?.message || 'Unable to upload category thumbnail.');
    } finally {
      setUploadingImage(false);
    }
  };

  const saveCategory = async (event) => {
    event.preventDefault();
    if (!editingCategory) return;
    setSavingCategory(true);
    setEditError('');
    try {
      await categoryService.update(editingCategory.id, {
        name: editingCategory.name,
        description: editingCategory.description,
        image: editingCategory.image,
        isActive: editingCategory.isActive,
      });
      setEditingCategory(null);
      await onRetry?.();
    } catch (err) {
      setEditError(err?.message || 'Unable to update category.');
    } finally {
      setSavingCategory(false);
    }
  };

  const handleRefreshAll = async () => {
    generationRef.current += 1;
    cacheRef.current = {};
    setProductsByCategory({});

    const openIds = Object.keys(expandedIds).filter((id) => expandedIds[id]);
    if (onRetry) {
      await onRetry();
    }
    openIds.forEach((id) => {
      loadCategoryProducts(id, { force: true });
    });
  };

  const categoryList = Array.isArray(categories) ? categories : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-serif text-4xl font-medium">Category Management</h1>
          <p className="text-xs text-muted mt-1">
            Expand any category to inspect its assigned catalog products, stock levels, and visibility.
          </p>
        </div>
        <button
          type="button"
          onClick={handleRefreshAll}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-sand bg-surface text-charcoal hover:border-charcoal transition-colors disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      <form
        onSubmit={editingCategory ? saveCategory : onCreateCategory}
        className="bg-surface border border-sand p-6 grid sm:grid-cols-4 gap-3 items-end"
      >
        {editingCategory && (
          <div className="sm:col-span-4 flex items-center justify-between gap-3">
            <h2 className="font-serif text-xl font-medium">Edit Category</h2>
            <button
              type="button"
              onClick={() => {
                setEditingCategory(null);
                setEditError('');
              }}
              className="inline-flex items-center gap-1 text-xs text-muted hover:text-charcoal"
            >
              <X className="w-3.5 h-3.5" /> Cancel
            </button>
          </div>
        )}
        <input
          required
          aria-label="Category Name"
          placeholder="Category Name"
          value={editingCategory ? editingCategory.name : newCat.name}
          onChange={(e) => editingCategory
            ? setEditingCategory({ ...editingCategory, name: e.target.value })
            : onChangeNewCat({ ...newCat, name: e.target.value })}
          className="input-field"
        />
        <input
          aria-label="Description"
          placeholder="Description"
          value={editingCategory ? editingCategory.description : newCat.description}
          onChange={(e) => editingCategory
            ? setEditingCategory({ ...editingCategory, description: e.target.value })
            : onChangeNewCat({ ...newCat, description: e.target.value })}
          className="input-field"
        />
        <div className="sm:col-span-2 flex items-center gap-2">
          <input
            aria-label="Image URL (optional)"
            placeholder="Image URL or upload →"
            value={editingCategory ? editingCategory.image : newCat.image}
            onChange={(e) => editingCategory
              ? setEditingCategory({ ...editingCategory, image: e.target.value })
              : onChangeNewCat({ ...newCat, image: e.target.value })}
            className="input-field flex-1 min-w-0"
          />
          <input
            ref={categoryFileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/avif"
            className="hidden"
            onChange={handleCategoryImageUpload}
          />
          <button
            type="button"
            disabled={uploadingImage || savingCategory}
            onClick={() => categoryFileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3 py-2.5 text-xs font-medium border border-sand bg-ivory text-charcoal hover:border-charcoal transition-colors shrink-0 disabled:opacity-50"
          >
            {uploadingImage ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <ImagePlus className="w-3.5 h-3.5" />
            )}
            Upload
          </button>
          {(editingCategory ? editingCategory.image : newCat.image) && (
            <img
              src={editingCategory ? editingCategory.image : newCat.image}
              alt="Category preview"
              className="w-10 h-10 object-cover border border-sand bg-ivory shrink-0"
            />
          )}
        </div>
        {editingCategory && (
          <label className="sm:col-span-3 inline-flex items-center gap-2 text-xs text-charcoal">
            <input
              type="checkbox"
              checked={editingCategory.isActive !== false}
              onChange={(e) =>
                setEditingCategory({ ...editingCategory, isActive: e.target.checked })
              }
            />
            Category Active (visible on storefront)
          </label>
        )}
        <button
          type="submit"
          disabled={savingCategory || uploadingImage}
          className="btn-primary py-2.5 disabled:opacity-60"
        >
          {savingCategory ? 'Saving...' : editingCategory ? 'Save Category' : 'Add Category'}
        </button>
      </form>

      {editError && <ErrorMessage message={editError} />}

      {loading && <LoadingSpinner label="Loading categories..." />}
      {error && <ErrorMessage message={error} onRetry={onRetry} />}

      {!loading && !error && categoryList.length === 0 && (
        <div className="bg-surface border border-sand p-8 text-center text-sm text-muted">
          No categories found. Add your first catalog category above.
        </div>
      )}

      {!loading && categoryList.length > 0 && (
        <>
          {/* Desktop & tablet expandable category table */}
          <div className="hidden md:block bg-surface border border-sand overflow-x-auto">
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
                {categoryList.map((c) => {
                  const isExpanded = Boolean(expandedIds[c.id]);
                  const cacheEntry = productsByCategory[c.id];
                  const displayCount = getCategoryDisplayCount(c, cacheEntry);
                  const panelId = `category-products-desktop-${c.id}`;

                  return (
                    <CategoryDesktopRows
                      key={c.id}
                      category={c}
                      isExpanded={isExpanded}
                      cacheEntry={cacheEntry}
                      displayCount={displayCount}
                      panelId={panelId}
                      onToggle={() => toggleCategory(c)}
                      onRetry={() => loadCategoryProducts(c.id, { force: true })}
                      onEdit={() => startEditingCategory(c)}
                      onDelete={() => onDeleteCategory(c.id)}
                    />
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile expandable category cards */}
          <div className="md:hidden space-y-3">
            {categoryList.map((c) => {
              const isExpanded = Boolean(expandedIds[c.id]);
              const cacheEntry = productsByCategory[c.id];
              const displayCount = getCategoryDisplayCount(c, cacheEntry);
              const panelId = `category-products-mobile-${c.id}`;

              return (
                <div key={c.id} className="bg-surface border border-sand">
                  <div className={`p-4 flex items-start justify-between gap-3 ${isExpanded ? 'bg-ivory/50' : ''}`}>
                    <button
                      type="button"
                      onClick={() => toggleCategory(c)}
                      aria-expanded={isExpanded}
                      aria-controls={panelId}
                      className="flex items-start gap-2.5 text-left flex-1 min-w-0"
                    >
                      <span className="mt-0.5 text-charcoal shrink-0">
                        {isExpanded ? (
                          <ChevronDown className="w-4 h-4" />
                        ) : (
                          <ChevronRight className="w-4 h-4" />
                        )}
                      </span>
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-medium text-charcoal break-words">
                            {c.name}
                          </span>
                          {c.isActive === false && (
                            <span className="px-1.5 py-0.5 text-[10px] font-medium bg-red-50/70 text-crimson border border-crimson/20">
                              Inactive
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] font-mono text-muted break-all">{c.slug}</p>
                        <p className="text-[11px] text-muted tabular-nums">
                          {displayCount} product{displayCount === 1 ? '' : 's'}
                        </p>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => startEditingCategory(c)}
                      className="text-charcoal hover:text-gold-dark inline-flex items-center gap-1 text-xs shrink-0 pt-0.5"
                    >
                      <Pencil className="w-3.5 h-3.5" /> Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteCategory(c.id)}
                      className="text-crimson hover:underline inline-flex items-center gap-1 text-xs shrink-0 pt-0.5"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Delete
                    </button>
                  </div>

                  {isExpanded && (
                    <div id={panelId} className="border-t border-sand bg-ivory/75 p-3.5">
                      <CategoryProductsDrawerContent
                        category={c}
                        entry={cacheEntry}
                        displayCount={displayCount}
                        onRetry={() => loadCategoryProducts(c.id, { force: true })}
                      />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}

function CategoryDesktopRows({
  category,
  isExpanded,
  cacheEntry,
  displayCount,
  panelId,
  onToggle,
  onRetry,
  onEdit,
  onDelete,
}) {
  return (
    <>
      <tr
        onClick={(e) => {
          if (!e.target.closest('button')) onToggle();
        }}
        className={`cursor-pointer transition-colors ${isExpanded ? 'bg-ivory/60' : 'hover:bg-ivory/35'}`}
      >
        <td className="p-3 font-medium">
          <button
            type="button"
            onClick={onToggle}
            aria-expanded={isExpanded}
            aria-controls={panelId}
            className="inline-flex items-center gap-2 text-left font-medium text-charcoal hover:text-gold-dark transition-colors"
          >
            {isExpanded ? (
              <ChevronDown className="w-4 h-4 text-charcoal shrink-0" />
            ) : (
              <ChevronRight className="w-4 h-4 text-muted shrink-0" />
            )}
            <span>{category.name}</span>
            {category.isActive === false && (
              <span className="px-1.5 py-0.5 text-[10px] font-medium bg-red-50/70 text-crimson border border-crimson/20">
                Inactive
              </span>
            )}
          </button>
        </td>
        <td className="p-3 font-mono text-muted">{category.slug}</td>
        <td className="p-3 tabular-nums">
          <button
            type="button"
            onClick={onToggle}
            aria-expanded={isExpanded}
            aria-controls={panelId}
            className="inline-flex items-center gap-1.5 px-2 py-0.5 text-xs border border-sand bg-ivory/70 hover:border-charcoal text-charcoal transition-colors tabular-nums"
          >
            <span>{displayCount}</span>
            <span className="text-[11px] text-muted">
              product{displayCount === 1 ? '' : 's'}
            </span>
          </button>
        </td>
        <td className="p-3 text-right whitespace-nowrap">
          <button
            type="button"
            onClick={onEdit}
            className="mr-3 text-charcoal hover:text-gold-dark inline-flex items-center gap-1"
          >
            <Pencil className="w-3.5 h-3.5" /> Edit
          </button>
          <button
            type="button"
            onClick={onDelete}
            className="text-crimson hover:underline inline-flex items-center gap-1"
          >
            <Trash2 className="w-3.5 h-3.5" /> Delete
          </button>
        </td>
      </tr>

      {isExpanded && (
        <tr id={panelId} className="bg-ivory/75">
          <td colSpan={4} className="p-4 lg:px-6 border-t border-sand/80">
            <CategoryProductsDrawerContent
              category={category}
              entry={cacheEntry}
              displayCount={displayCount}
              onRetry={onRetry}
            />
          </td>
        </tr>
      )}
    </>
  );
}
