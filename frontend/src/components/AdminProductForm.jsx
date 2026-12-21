import { useEffect, useState } from 'react';
import { Loader2, Pencil, Plus, X } from 'lucide-react';
import { adminService } from '../services/adminService';
import { productService } from '../services/productService';
import { ProductImageManager } from './ProductImageManager';

function mapExistingImagesToState(productImages = []) {
  const ordered = [...productImages].sort((a, b) => {
    if (a.isPrimary !== b.isPrimary) return a.isPrimary ? -1 : 1;
    return (a.sortOrder ?? 0) - (b.sortOrder ?? 0);
  });

  return ordered.map((img) => ({
    localKey: img.id,
    id: img.id,
    imageUrl: img.imageUrl,
    publicId: img.publicId || null,
    altText: img.altText || '',
    width: img.width ?? null,
    height: img.height ?? null,
    format: img.format || null,
    bytes: img.bytes ?? null,
    isPrimary: Boolean(img.isPrimary),
    pendingFile: null,
    previewUrl: null,
  }));
}

function buildInitialForm(editingProduct, categories) {
  if (editingProduct) {
    return {
      name: editingProduct.name || '',
      sku: editingProduct.sku || '',
      price: editingProduct.price ?? '',
      discountPrice: editingProduct.discountPrice ?? '',
      stock: String(editingProduct.stock ?? 0),
      categoryId: editingProduct.categoryId || editingProduct.category?.id || categories?.[0]?.id || '',
      description: editingProduct.description || '',
      isActive: editingProduct.isActive !== undefined ? Boolean(editingProduct.isActive) : true,
    };
  }
  return {
    name: '',
    sku: '',
    price: '',
    discountPrice: '',
    stock: '10',
    categoryId: categories?.[0]?.id || '',
    description: '',
    isActive: true,
  };
}

export function AdminProductForm({
  categories = [],
  editingProduct = null,
  onSuccess,
  onCancelEdit,
  onError,
}) {
  const isEditing = Boolean(editingProduct);
  const [form, setForm] = useState(() => buildInitialForm(editingProduct, categories));
  const [images, setImages] = useState(() =>
    editingProduct ? mapExistingImagesToState(editingProduct.images) : []
  );
  const [submitting, setSubmitting] = useState(false);
  const [progressLabel, setProgressLabel] = useState('');

  useEffect(() => {
    setForm(buildInitialForm(editingProduct, categories));
    setImages(editingProduct ? mapExistingImagesToState(editingProduct.images) : []);
  }, [editingProduct, categories]);

  const validateFields = () => {
    const name = form.name.trim();
    const sku = form.sku.trim();
    const description = form.description.trim();
    const price = Number(form.price);
    const discountPrice =
      form.discountPrice !== '' && form.discountPrice !== null ? Number(form.discountPrice) : null;
    const stock = Number(form.stock === '' ? 0 : form.stock);
    const categoryId = form.categoryId || categories?.[0]?.id;

    if (name.length < 2) return 'Product name must be at least 2 characters.';
    if (sku.length < 2) return 'SKU must be at least 2 characters.';
    if (Number.isNaN(price) || price <= 0) return 'Price must be a positive number.';
    if (discountPrice !== null && (Number.isNaN(discountPrice) || discountPrice < 0 || discountPrice >= price)) {
      return 'Discount price must be non-negative and less than regular price.';
    }
    if (!Number.isInteger(stock) || stock < 0) return 'Stock must be a non-negative integer.';
    if (!categoryId) return 'Please select a product category.';
    if (description.length < 10) return 'Product description must be at least 10 characters.';
    return null;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    onError?.('');

    const validationError = validateFields();
    if (validationError) {
      onError?.(validationError);
      return;
    }

    setSubmitting(true);
    const newlyUploadedPublicIds = [];

    try {
      const pendingItems = images.filter((img) => Boolean(img.pendingFile));
      const uploadedByKey = new Map();

      // Upload sequentially so each request remains safely under Vercel's 4.5 MB payload limit
      for (let i = 0; i < pendingItems.length; i += 1) {
        const item = pendingItems[i];
        setProgressLabel(`Uploading image ${i + 1} of ${pendingItems.length}...`);
        const asset = await adminService.uploadProductImage(item.pendingFile);
        if (asset?.publicId) {
          newlyUploadedPublicIds.push(asset.publicId);
        }
        uploadedByKey.set(item.localKey, asset);
      }

      setProgressLabel(isEditing ? 'Saving product updates...' : 'Saving new product...');

      const resolvedImages = images.map((item, index) => {
        const uploaded = uploadedByKey.get(item.localKey);
        return {
          ...(item.id ? { id: item.id } : {}),
          imageUrl: uploaded ? uploaded.imageUrl : item.imageUrl,
          publicId: uploaded ? uploaded.publicId : item.publicId || null,
          altText: item.altText?.trim() ? item.altText.trim() : null,
          width: uploaded ? uploaded.width : item.width,
          height: uploaded ? uploaded.height : item.height,
          format: uploaded ? uploaded.format : item.format,
          bytes: uploaded ? uploaded.bytes : item.bytes,
          sortOrder: index,
          isPrimary: Boolean(item.isPrimary),
        };
      });

      const payload = {
        name: form.name.trim(),
        sku: form.sku.trim().toUpperCase(),
        price: Number(form.price),
        discountPrice:
          form.discountPrice !== '' && form.discountPrice !== null
            ? Number(form.discountPrice)
            : null,
        stock: Number(form.stock || 0),
        categoryId: form.categoryId || categories?.[0]?.id,
        description: form.description.trim(),
        isActive: Boolean(form.isActive),
        images: resolvedImages,
      };

      const saved = isEditing
        ? await productService.update(editingProduct.id, payload)
        : await productService.create(payload);

      if (!isEditing) {
        setForm(buildInitialForm(null, categories));
        setImages([]);
      }

      await onSuccess?.(saved, isEditing);
    } catch (err) {
      if (newlyUploadedPublicIds.length > 0) {
        await adminService.cleanupProductImages(newlyUploadedPublicIds).catch(() => {});
      }
      onError?.(err.message || 'Unable to save product.');
    } finally {
      setSubmitting(false);
      setProgressLabel('');
    }
  };

  return (
    <form onSubmit={handleSubmit} className="bg-surface border border-sand p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-sand pb-3">
        <h2 className="font-serif text-2xl flex items-center gap-2">
          {isEditing ? (
            <>
              <Pencil className="w-5 h-5 text-gold" /> Edit Product: {editingProduct.name}
            </>
          ) : (
            <>
              <Plus className="w-5 h-5 text-gold" /> Add New Product
            </>
          )}
        </h2>
        {isEditing && (
          <button
            type="button"
            disabled={submitting}
            onClick={onCancelEdit}
            className="text-xs font-semibold uppercase tracking-wider text-muted hover:text-charcoal inline-flex items-center gap-1"
          >
            <X className="w-4 h-4" /> Cancel Edit
          </button>
        )}
      </div>

      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div>
          <label className="field-label">Product Name</label>
          <input
            required
            disabled={submitting}
            placeholder="Product Name"
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            className="input-field"
          />
        </div>
        <div>
          <label className="field-label">SKU</label>
          <input
            required
            disabled={submitting}
            placeholder="SKU (e.g. JD-MF-010)"
            value={form.sku}
            onChange={(e) => setForm({ ...form, sku: e.target.value })}
            className="input-field uppercase"
          />
        </div>
        <div>
          <label className="field-label">Price (INR)</label>
          <input
            required
            disabled={submitting}
            type="number"
            step="0.01"
            min="1"
            placeholder="Price (INR)"
            value={form.price}
            onChange={(e) => setForm({ ...form, price: e.target.value })}
            className="input-field"
          />
        </div>
        <div>
          <label className="field-label">Discount Price (opt)</label>
          <input
            disabled={submitting}
            type="number"
            step="0.01"
            min="0"
            placeholder="Discount Price (opt)"
            value={form.discountPrice}
            onChange={(e) => setForm({ ...form, discountPrice: e.target.value })}
            className="input-field"
          />
        </div>
      </div>

      <div className="grid sm:grid-cols-3 gap-3 items-end">
        <div>
          <label className="field-label">Category</label>
          <select
            required
            disabled={submitting}
            value={form.categoryId || categories?.[0]?.id || ''}
            onChange={(e) => setForm({ ...form, categoryId: e.target.value })}
            className="input-field"
          >
            {(categories || []).map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="field-label">Stock</label>
          <input
            required
            disabled={submitting}
            type="number"
            min="0"
            placeholder="Stock"
            value={form.stock}
            onChange={(e) => setForm({ ...form, stock: e.target.value })}
            className="input-field"
          />
        </div>
        <label className="flex items-center gap-2.5 border border-sand bg-ivory/40 px-3.5 py-2.5 text-xs font-medium text-charcoal cursor-pointer">
          <input
            type="checkbox"
            disabled={submitting}
            checked={Boolean(form.isActive)}
            onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
            className="accent-charcoal w-4 h-4"
          />
          Active &amp; visible on storefront
        </label>
      </div>

      <div>
        <label className="field-label">Description</label>
        <textarea
          required
          disabled={submitting}
          minLength={10}
          rows={3}
          placeholder="Product description (at least 10 characters)..."
          value={form.description}
          onChange={(e) => setForm({ ...form, description: e.target.value })}
          className="input-field"
        />
      </div>

      <ProductImageManager images={images} onChange={setImages} disabled={submitting} />

      <div className="flex flex-wrap items-center gap-3 pt-2">
        <button type="submit" disabled={submitting} className="btn-primary">
          {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
          {submitting ? progressLabel || 'Saving...' : isEditing ? 'Save Product Changes' : 'Create Product'}
        </button>
        {isEditing && (
          <button type="button" disabled={submitting} onClick={onCancelEdit} className="btn-outline">
            Cancel
          </button>
        )}
      </div>
    </form>
  );
}
