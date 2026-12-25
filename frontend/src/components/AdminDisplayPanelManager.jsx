import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Eye,
  EyeOff,
  ImagePlus,
  Images,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { adminService } from '../services/adminService';
import { ErrorMessage } from './ErrorMessage';
import { LoadingSpinner } from './LoadingSpinner';

const ALLOWED_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/avif']);
const MAX_IMAGE_SIZE = 4 * 1024 * 1024;

function createEmptyForm() {
  return {
    imageUrl: '',
    publicId: '',
    title: '',
    description: '',
    buttonText: '',
    buttonUrl: '',
    altText: '',
    isActive: true,
  };
}

function formatDate(value) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
}

function SlideStatus({ isActive }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 border px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider ${
        isActive
          ? 'border-forest/25 bg-green-50 text-forest'
          : 'border-sand bg-ivory text-muted'
      }`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${isActive ? 'bg-forest' : 'bg-muted/60'}`} />
      {isActive ? 'Active' : 'Inactive'}
    </span>
  );
}

export function AdminDisplayPanelManager() {
  const [slides, setSlides] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [actionError, setActionError] = useState('');
  const [notice, setNotice] = useState('');
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(createEmptyForm);
  const [selectedFile, setSelectedFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [saving, setSaving] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(null);
  const [isMutating, setIsMutating] = useState(false);
  const formRef = useRef(null);

  const loadSlides = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const result = await adminService.getDisplayPanelSlides();
      setSlides(Array.isArray(result) ? result : []);
    } catch (error) {
      setLoadError(error.message || 'Unable to load homepage slides.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSlides();
  }, [loadSlides]);

  useEffect(() => {
    if (!selectedFile) {
      setPreviewUrl(form.imageUrl || '');
      return undefined;
    }

    const objectUrl = URL.createObjectURL(selectedFile);
    setPreviewUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [selectedFile, form.imageUrl]);

  const resetEditor = () => {
    setEditingId(null);
    setForm(createEmptyForm());
    setSelectedFile(null);
    setUploadProgress(null);
    setActionError('');
    setNotice('');
  };

  const startEditing = (slide) => {
    setEditingId(slide.id);
    setForm({
      imageUrl: slide.imageUrl || '',
      publicId: slide.publicId || '',
      title: slide.title || '',
      description: slide.description || '',
      buttonText: slide.buttonText || '',
      buttonUrl: slide.buttonUrl || '',
      altText: slide.altText || '',
      isActive: Boolean(slide.isActive),
    });
    setSelectedFile(null);
    setUploadProgress(null);
    setActionError('');
    setNotice('');
    formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleFileChange = (event) => {
    const file = event.currentTarget.files?.[0] || null;
    event.currentTarget.value = '';
    if (!file) return;
    if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
      setActionError('Choose a JPEG, PNG, WebP, or AVIF image.');
      return;
    }
    if (file.size > MAX_IMAGE_SIZE) {
      setActionError('Image size must not exceed 4 MB.');
      return;
    }
    setActionError('');
    setSelectedFile(file);
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setActionError('');
    setNotice('');
    if (!selectedFile && !form.imageUrl) {
      setActionError('Choose an image before saving this slide.');
      return;
    }
    if (Boolean(form.buttonText.trim()) !== Boolean(form.buttonUrl.trim())) {
      setActionError('Enter both button text and destination, or leave both blank.');
      return;
    }

    setSaving(true);
    setUploadProgress(null);
    let uploadedAsset = null;
    try {
      if (selectedFile) {
        uploadedAsset = await adminService.uploadDisplayPanelImage(selectedFile, (eventProgress) => {
          if (eventProgress.total) {
            setUploadProgress(Math.round((eventProgress.loaded / eventProgress.total) * 100));
          }
        });
      }

      const payload = {
        imageUrl: uploadedAsset?.imageUrl || form.imageUrl,
        publicId: uploadedAsset?.publicId || form.publicId,
        title: form.title.trim(),
        description: form.description.trim(),
        buttonText: form.buttonText.trim(),
        buttonUrl: form.buttonUrl.trim(),
        altText: form.altText.trim(),
        isActive: Boolean(form.isActive),
      };

      let savedSlide;
      let cleanup = null;
      if (editingId) {
        const result = await adminService.updateDisplayPanelSlide(editingId, payload);
        savedSlide = result.slide;
        cleanup = result.cloudinaryCleanup;
        setSlides((current) => current.map((slide) => (slide.id === editingId ? savedSlide : slide)));
      } else {
        savedSlide = await adminService.createDisplayPanelSlide(payload);
        setSlides((current) => [...current, savedSlide].sort((a, b) => a.displayOrder - b.displayOrder));
      }

      setNotice(
        cleanup?.failed
          ? 'Slide saved. The previous Cloudinary image could not be removed.'
          : cleanup?.preserved
            ? 'Slide saved. The previous image is still used elsewhere and was kept.'
          : editingId
            ? 'Slide updated successfully.'
            : 'Slide created successfully.'
      );
      setEditingId(null);
      setForm(createEmptyForm());
      setSelectedFile(null);
      setUploadProgress(null);
    } catch (error) {
      // Keep the uploaded asset when the request outcome is unknown (for example a timeout),
      // since the slide write may have succeeded and now reference it.
      if (uploadedAsset?.publicId && error.status) {
        await adminService.cleanupDisplayPanelUploads([uploadedAsset.publicId]).catch(() => {});
      }
      setActionError(error.message || 'Unable to save this slide.');
    } finally {
      setSaving(false);
    }
  };

  const toggleSlide = async (slide) => {
    setActionError('');
    setNotice('');
    setIsMutating(true);
    try {
      const updated = await adminService.setDisplayPanelSlideActive(slide.id, !slide.isActive);
      setSlides((current) => current.map((item) => (item.id === updated.id ? updated : item)));
      setNotice(`Slide ${updated.isActive ? 'activated' : 'deactivated'}.`);
    } catch (error) {
      setActionError(error.message || 'Unable to update slide status.');
    } finally {
      setIsMutating(false);
    }
  };

  const deleteSlide = async (slide) => {
    const label = slide.title?.trim() || 'this image-only slide';
    if (!window.confirm(`Delete ${label}? Its image is removed from Cloudinary only when no other record uses it.`)) {
      return;
    }

    setActionError('');
    setNotice('');
    setIsMutating(true);
    try {
      const cleanup = await adminService.deleteDisplayPanelSlide(slide.id);
      setSlides((current) => current.filter((item) => item.id !== slide.id));
      setNotice(
        cleanup?.failed
          ? 'Slide deleted. Its Cloudinary image could not be removed.'
          : cleanup?.preserved
            ? 'Slide deleted. Its image is still used elsewhere and was kept.'
          : 'Slide deleted successfully.'
      );
      if (editingId === slide.id) resetEditor();
    } catch (error) {
      setActionError(error.message || 'Unable to delete this slide.');
    } finally {
      setIsMutating(false);
    }
  };

  const moveSlide = async (slideIndex, direction) => {
    const sortedSlides = [...slides].sort((a, b) => a.displayOrder - b.displayOrder);
    const targetIndex = slideIndex + direction;
    if (targetIndex < 0 || targetIndex >= sortedSlides.length) return;

    [sortedSlides[slideIndex], sortedSlides[targetIndex]] = [
      sortedSlides[targetIndex],
      sortedSlides[slideIndex],
    ];
    setActionError('');
    setNotice('');
    setIsMutating(true);
    try {
      const reordered = await adminService.reorderDisplayPanelSlides(sortedSlides.map((slide) => slide.id));
      setSlides(reordered);
      setNotice('Slide order updated.');
    } catch (error) {
      setActionError(error.message || 'Unable to change slide order.');
    } finally {
      setIsMutating(false);
    }
  };

  const sortedSlides = [...slides].sort((a, b) => a.displayOrder - b.displayOrder);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-gold-dark">Storefront presentation</p>
          <h1 className="font-serif text-3xl sm:text-4xl font-medium mt-1">Display Panel</h1>
          <p className="text-sm text-muted mt-2 max-w-2xl">
            Manage the homepage hero slideshow. Image-only slides are supported; optional copy and buttons appear only when supplied.
          </p>
        </div>
        <button
          type="button"
          onClick={resetEditor}
          className="btn-primary"
          disabled={saving}
        >
          <Plus className="h-4 w-4" /> Add Slide
        </button>
      </div>

      {notice && (
        <div className="border border-forest/25 bg-green-50 px-4 py-3 text-sm text-forest" role="status">
          {notice}
        </div>
      )}
      {actionError && <ErrorMessage message={actionError} />}

      <form ref={formRef} onSubmit={handleSubmit} className="bg-surface border border-sand p-4 sm:p-6 space-y-5">
        <div className="flex items-center justify-between gap-3 border-b border-sand pb-3">
          <h2 className="font-serif text-2xl inline-flex items-center gap-2">
            {editingId ? <Pencil className="h-5 w-5 text-gold" /> : <ImagePlus className="h-5 w-5 text-gold" />}
            {editingId ? 'Edit Slide' : 'Add Homepage Slide'}
          </h2>
          {editingId && (
            <button type="button" onClick={resetEditor} className="inline-flex items-center gap-1 text-xs font-semibold uppercase tracking-wider text-muted hover:text-charcoal">
              <X className="h-4 w-4" /> Cancel
            </button>
          )}
        </div>

        <div className="grid gap-5 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)]">
          <div className="space-y-2">
            <p className="field-label">Slide image <span className="text-crimson">*</span></p>
            <div className="aspect-video overflow-hidden border border-sand bg-ivory flex items-center justify-center">
              {previewUrl ? (
                <img src={previewUrl} alt={form.altText || form.title || 'Homepage slide preview'} className="h-full w-full object-cover" />
              ) : (
                <div className="text-center text-muted">
                  <Images className="mx-auto h-8 w-8 text-muted/60" />
                  <p className="mt-2 text-xs">Image preview will appear here</p>
                </div>
              )}
            </div>
            <label className="field-label" htmlFor="display-panel-image">Upload or replace image</label>
            <input
              id="display-panel-image"
              type="file"
              accept="image/jpeg,image/png,image/webp,image/avif"
              onChange={handleFileChange}
              disabled={saving}
              className="block w-full text-xs text-muted file:mr-3 file:border file:border-sand file:bg-ivory file:px-3 file:py-2 file:text-xs file:font-semibold file:text-charcoal hover:file:border-charcoal"
            />
            <p className="text-[11px] text-muted">JPEG, PNG, WebP or AVIF · Maximum 4 MB</p>
            {selectedFile && <p className="text-xs text-charcoal truncate">Selected: {selectedFile.name}</p>}
            {saving && selectedFile && (
              <div className="space-y-1" role="status" aria-live="polite">
                <div className="flex justify-between text-[11px] text-muted">
                  <span>Uploading image to Cloudinary…</span>
                  <span>{uploadProgress === null ? 'Uploading' : `${uploadProgress}%`}</span>
                </div>
                <div className="h-1.5 overflow-hidden bg-sand">
                  <div
                    className={`h-full bg-gold transition-[width] duration-200 ${uploadProgress === null ? 'w-1/3 animate-pulse' : ''}`}
                    style={uploadProgress === null ? undefined : { width: `${uploadProgress}%` }}
                  />
                </div>
              </div>
            )}
          </div>

          <div className="grid content-start gap-4 sm:grid-cols-2">
            <label className="sm:col-span-2">
              <span className="field-label">Slide title <span className="font-normal normal-case tracking-normal">(optional)</span></span>
              <input className="input-field" maxLength={160} value={form.title} onChange={(event) => setForm((current) => ({ ...current, title: event.target.value }))} placeholder="Curated Walls. Timeless Stories." />
            </label>
            <label className="sm:col-span-2">
              <span className="field-label">Subtitle or description <span className="font-normal normal-case tracking-normal">(optional)</span></span>
              <textarea className="input-field min-h-24 resize-y" maxLength={1200} value={form.description} onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))} placeholder="A short description for this slide" />
            </label>
            <label>
              <span className="field-label">Button text <span className="font-normal normal-case tracking-normal">(optional)</span></span>
              <input className="input-field" maxLength={80} value={form.buttonText} onChange={(event) => setForm((current) => ({ ...current, buttonText: event.target.value }))} placeholder="Explore collection" />
            </label>
            <label>
              <span className="field-label">Button destination <span className="font-normal normal-case tracking-normal">(optional)</span></span>
              <input className="input-field" maxLength={2048} value={form.buttonUrl} onChange={(event) => setForm((current) => ({ ...current, buttonUrl: event.target.value }))} placeholder="/shop or https://…" />
            </label>
            <label className="sm:col-span-2">
              <span className="field-label">Image alt text <span className="font-normal normal-case tracking-normal">(optional)</span></span>
              <input className="input-field" maxLength={255} value={form.altText} onChange={(event) => setForm((current) => ({ ...current, altText: event.target.value }))} placeholder="Describe the image for screen readers" />
            </label>
            <label className="sm:col-span-2 flex items-center gap-3 border border-sand bg-ivory/70 px-3 py-3">
              <input type="checkbox" checked={form.isActive} onChange={(event) => setForm((current) => ({ ...current, isActive: event.target.checked }))} className="h-4 w-4 accent-[#B9904C]" />
              <span>
                <span className="block text-xs font-semibold text-charcoal">Active on homepage</span>
                <span className="block text-[11px] text-muted mt-0.5">Inactive slides remain saved in this panel.</span>
              </span>
            </label>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 border-t border-sand pt-4">
          <button type="submit" disabled={saving} className="btn-gold disabled:cursor-not-allowed disabled:opacity-50">
            {saving ? 'Saving…' : editingId ? 'Save Slide' : 'Create Slide'}
          </button>
          {!editingId && (
            <span className="text-xs text-muted">Title, description and button are optional.</span>
          )}
        </div>
      </form>

      <section className="space-y-4" aria-labelledby="display-panel-slides-heading">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="display-panel-slides-heading" className="font-serif text-2xl">Homepage Slides</h2>
          <p className="text-xs text-muted">Use the arrows to set storefront order.</p>
        </div>
        {loading && <LoadingSpinner label="Loading homepage slides…" />}
        {loadError && <ErrorMessage message={loadError} onRetry={loadSlides} />}
        {!loading && !loadError && sortedSlides.length === 0 && (
          <div className="border border-dashed border-sand bg-surface px-5 py-10 text-center">
            <Images className="mx-auto h-8 w-8 text-muted/60" />
            <h3 className="mt-3 font-serif text-xl">No homepage slides yet</h3>
            <p className="mt-1 text-sm text-muted">Add an image to create your first Display Panel slide.</p>
          </div>
        )}
        {!loading && sortedSlides.length > 0 && (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {sortedSlides.map((slide, index) => (
              <article key={slide.id} className="overflow-hidden border border-sand bg-surface">
                <div className="relative aspect-video bg-ivory">
                  <img src={slide.imageUrl} alt={slide.altText || slide.title || 'Homepage slide'} loading="lazy" className="h-full w-full object-cover" />
                  <span className="absolute left-3 top-3 border border-white/30 bg-charcoal/85 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-white">
                    Order {String(index + 1).padStart(2, '0')}
                  </span>
                </div>
                <div className="space-y-3 p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="font-serif text-xl leading-tight break-words">{slide.title || 'Image-only slide'}</h3>
                      {slide.description && <p className="mt-1 line-clamp-3 text-xs leading-relaxed text-muted">{slide.description}</p>}
                    </div>
                    <SlideStatus isActive={slide.isActive} />
                  </div>
                  {(slide.buttonText || slide.buttonUrl) && (
                    <p className="text-xs text-muted break-all">
                      Button: <span className="font-semibold text-charcoal">{slide.buttonText || '—'}</span>
                      {slide.buttonUrl && <span className="block mt-0.5">{slide.buttonUrl}</span>}
                    </p>
                  )}
                  <dl className="grid grid-cols-1 gap-1 border-t border-sand pt-3 text-[10px] text-muted sm:grid-cols-2">
                    <div><dt className="inline font-semibold uppercase tracking-wide">Created </dt><dd className="inline">{formatDate(slide.createdAt)}</dd></div>
                    <div><dt className="inline font-semibold uppercase tracking-wide">Updated </dt><dd className="inline">{formatDate(slide.updatedAt)}</dd></div>
                  </dl>
                  <div className="flex flex-wrap items-center gap-1.5 border-t border-sand pt-3">
                    <button type="button" onClick={() => moveSlide(index, -1)} disabled={isMutating || index === 0} className="inline-flex h-9 w-9 items-center justify-center border border-sand text-muted hover:border-charcoal hover:text-charcoal disabled:cursor-not-allowed disabled:opacity-40" aria-label={`Move ${slide.title || 'slide'} up`}>
                      <ArrowUp className="h-4 w-4" />
                    </button>
                    <button type="button" onClick={() => moveSlide(index, 1)} disabled={isMutating || index === sortedSlides.length - 1} className="inline-flex h-9 w-9 items-center justify-center border border-sand text-muted hover:border-charcoal hover:text-charcoal disabled:cursor-not-allowed disabled:opacity-40" aria-label={`Move ${slide.title || 'slide'} down`}>
                      <ArrowDown className="h-4 w-4" />
                    </button>
                    <button type="button" onClick={() => toggleSlide(slide)} disabled={isMutating} className="inline-flex h-9 items-center gap-1.5 border border-sand px-2.5 text-[10px] font-semibold uppercase tracking-wider text-charcoal hover:border-charcoal disabled:opacity-50">
                      {slide.isActive ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                      {slide.isActive ? 'Deactivate' : 'Activate'}
                    </button>
                    <button type="button" onClick={() => startEditing(slide)} disabled={isMutating || saving} className="inline-flex h-9 items-center gap-1.5 border border-sand px-2.5 text-[10px] font-semibold uppercase tracking-wider text-charcoal hover:border-charcoal disabled:opacity-50">
                      <Pencil className="h-3.5 w-3.5" /> Edit
                    </button>
                    <button type="button" onClick={() => deleteSlide(slide)} disabled={isMutating || saving} className="inline-flex h-9 items-center gap-1.5 border border-crimson/20 px-2.5 text-[10px] font-semibold uppercase tracking-wider text-crimson hover:border-crimson disabled:opacity-50">
                      <Trash2 className="h-3.5 w-3.5" /> Delete
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
