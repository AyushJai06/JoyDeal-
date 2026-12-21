import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ImagePlus,
  RefreshCw,
  Star,
  Trash2,
  Upload,
} from 'lucide-react';

export const MAX_PRODUCT_IMAGES = 8;
export const MAX_IMAGE_BYTES = 4 * 1024 * 1024; // 4 MB per image
const ACCEPTED_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/avif'];
const ACCEPT_ATTR = ACCEPTED_TYPES.join(',');

function formatBytes(bytes) {
  if (!bytes || Number.isNaN(Number(bytes))) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function makeLocalKey() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `img-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function ProductImageManager({ images = [], onChange, disabled = false }) {
  const [pickerError, setPickerError] = useState('');
  const [dragActive, setDragActive] = useState(false);
  const [replaceTargetKey, setReplaceTargetKey] = useState(null);

  const addInputRef = useRef(null);
  const replaceInputRef = useRef(null);
  const activeUrlsRef = useRef(new Set());

  // Clean up orphaned object URLs when images are reset/removed and on unmount
  useEffect(() => {
    const currentUrls = new Set(images.map((item) => item.previewUrl).filter(Boolean));
    for (const url of activeUrlsRef.current) {
      if (!currentUrls.has(url)) {
        URL.revokeObjectURL(url);
        activeUrlsRef.current.delete(url);
      }
    }
  }, [images]);

  useEffect(() => {
    const urls = activeUrlsRef.current;
    return () => {
      urls.forEach((url) => URL.revokeObjectURL(url));
      urls.clear();
    };
  }, []);

  const createTrackedPreview = (file) => {
    const url = URL.createObjectURL(file);
    activeUrlsRef.current.add(url);
    return url;
  };

  const revokeTrackedPreview = (url) => {
    if (url && activeUrlsRef.current.has(url)) {
      URL.revokeObjectURL(url);
      activeUrlsRef.current.delete(url);
    }
  };

  const validateFile = (file) => {
    if (!ACCEPTED_TYPES.includes(file.type)) {
      return `"${file.name}" has unsupported format. Allowed: JPEG, PNG, WebP, AVIF.`;
    }
    if (file.size === 0 || file.size > MAX_IMAGE_BYTES) {
      return `"${file.name}" exceeds the 4 MB maximum file size.`;
    }
    return null;
  };

  const appendFiles = (fileList) => {
    setPickerError('');
    const files = Array.from(fileList || []);
    if (files.length === 0) return;

    const remainingSlots = MAX_PRODUCT_IMAGES - images.length;
    if (remainingSlots <= 0) {
      setPickerError(`Maximum of ${MAX_PRODUCT_IMAGES} images per product reached.`);
      return;
    }

    const errors = [];
    const accepted = [];

    for (const file of files) {
      if (accepted.length >= remainingSlots) {
        errors.push(`Only the first ${remainingSlots} file(s) were added (max ${MAX_PRODUCT_IMAGES} per product).`);
        break;
      }
      const err = validateFile(file);
      if (err) {
        errors.push(err);
      } else {
        accepted.push({
          localKey: makeLocalKey(),
          id: null,
          imageUrl: '',
          publicId: null,
          altText: '',
          width: null,
          height: null,
          format: file.type.split('/')[1] || null,
          bytes: file.size,
          isPrimary: images.length === 0 && accepted.length === 0,
          pendingFile: file,
          previewUrl: createTrackedPreview(file),
        });
      }
    }

    if (errors.length > 0) {
      setPickerError(errors[0]);
    }
    if (accepted.length > 0) {
      onChange([...images, ...accepted]);
    }
  };

  const handleAddFilesChange = (e) => {
    appendFiles(e.target.files);
    e.target.value = '';
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setDragActive(false);
    if (disabled) return;
    appendFiles(e.dataTransfer?.files);
  };

  const triggerReplace = (localKey) => {
    if (disabled) return;
    setPickerError('');
    setReplaceTargetKey(localKey);
    replaceInputRef.current?.click();
  };

  const handleReplaceFileChange = (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !replaceTargetKey) return;

    const err = validateFile(file);
    if (err) {
      setPickerError(err);
      setReplaceTargetKey(null);
      return;
    }

    const next = images.map((item) => {
      if (item.localKey !== replaceTargetKey) return item;
      revokeTrackedPreview(item.previewUrl);
      return {
        ...item,
        pendingFile: file,
        previewUrl: createTrackedPreview(file),
        width: null,
        height: null,
        format: file.type.split('/')[1] || item.format,
        bytes: file.size,
      };
    });

    onChange(next);
    setReplaceTargetKey(null);
  };

  const handleSetPrimary = (localKey) => {
    onChange(
      images.map((item) => ({
        ...item,
        isPrimary: item.localKey === localKey,
      }))
    );
  };

  const handleMove = (index, direction) => {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= images.length) return;
    const copy = [...images];
    const [moved] = copy.splice(index, 1);
    copy.splice(targetIndex, 0, moved);
    onChange(copy);
  };

  const handleRemove = (localKey) => {
    const removed = images.find((img) => img.localKey === localKey);
    if (removed?.previewUrl) {
      revokeTrackedPreview(removed.previewUrl);
    }
    const remaining = images.filter((img) => img.localKey !== localKey);
    if (remaining.length > 0 && !remaining.some((img) => img.isPrimary)) {
      remaining[0] = { ...remaining[0], isPrimary: true };
    }
    onChange(remaining);
  };

  const handleAltChange = (localKey, altText) => {
    onChange(
      images.map((item) => (item.localKey === localKey ? { ...item, altText } : item))
    );
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="field-label mb-0">
          Product Images ({images.length}/{MAX_PRODUCT_IMAGES})
        </label>
        <span className="text-[11px] text-muted">
          JPEG, PNG, WebP or AVIF · Max 4 MB each · Uploaded securely via Cloudinary on save
        </span>
      </div>

      {/* Dropzone & Multi-file Picker */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          if (!disabled) setDragActive(true);
        }}
        onDragLeave={() => setDragActive(false)}
        onDrop={handleDrop}
        className={`border border-dashed p-5 text-center transition-colors ${
          dragActive
            ? 'border-gold bg-gold-soft/40'
            : 'border-sand bg-ivory/60 hover:border-charcoal/50'
        }`}
      >
        <input
          ref={addInputRef}
          type="file"
          accept={ACCEPT_ATTR}
          multiple
          disabled={disabled || images.length >= MAX_PRODUCT_IMAGES}
          onChange={handleAddFilesChange}
          className="hidden"
        />
        <input
          ref={replaceInputRef}
          type="file"
          accept={ACCEPT_ATTR}
          disabled={disabled}
          onChange={handleReplaceFileChange}
          className="hidden"
        />

        <div className="flex flex-col items-center gap-2">
          <ImagePlus className="w-6 h-6 text-gold-dark" />
          <p className="text-xs text-charcoal font-medium">
            Drag and drop product images here, or pick multiple files from your computer
          </p>
          <button
            type="button"
            disabled={disabled || images.length >= MAX_PRODUCT_IMAGES}
            onClick={() => addInputRef.current?.click()}
            className="btn-outline py-2 px-4 text-[11px]"
          >
            <Upload className="w-3.5 h-3.5" />
            {images.length >= MAX_PRODUCT_IMAGES ? 'Maximum 8 Images Selected' : 'Select Images'}
          </button>
        </div>
      </div>

      {pickerError && (
        <p className="text-xs text-crimson bg-red-50/70 border border-crimson/30 px-3 py-2">
          {pickerError}
        </p>
      )}

      {/* Pre-save & Existing Gallery Previews */}
      {images.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
          {images.map((img, index) => {
            const src = img.previewUrl || img.imageUrl;
            const isQueuedNew = Boolean(img.pendingFile && !img.id);
            const isQueuedReplace = Boolean(img.pendingFile && img.id);

            return (
              <div
                key={img.localKey}
                className={`border bg-surface p-2.5 space-y-2 ${
                  img.isPrimary ? 'border-gold ring-1 ring-gold/40' : 'border-sand'
                }`}
              >
                <div className="relative aspect-[4/5] bg-sand/30 overflow-hidden">
                  {src ? (
                    <img
                      src={src}
                      alt={img.altText || `Product preview ${index + 1}`}
                      className="w-full h-full object-cover"
                    />
                  ) : null}

                  <div className="absolute top-1.5 left-1.5 flex flex-col gap-1">
                    {img.isPrimary && (
                      <span className="bg-charcoal text-white text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 inline-flex items-center gap-1">
                        <Star className="w-2.5 h-2.5 text-gold fill-gold" /> Primary
                      </span>
                    )}
                    {(isQueuedNew || isQueuedReplace) && (
                      <span className="bg-gold text-white text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5">
                        {isQueuedReplace ? 'Pending Replace' : 'Ready to Upload'}
                      </span>
                    )}
                  </div>
                </div>

                <div className="text-[10px] text-muted flex items-center justify-between gap-1 font-mono">
                  <span className="uppercase">{img.format || 'IMG'}</span>
                  <span>
                    {img.width && img.height ? `${img.width}x${img.height}` : formatBytes(img.bytes)}
                  </span>
                </div>

                <input
                  type="text"
                  maxLength={255}
                  disabled={disabled}
                  placeholder="Alt text (optional)"
                  value={img.altText || ''}
                  onChange={(e) => handleAltChange(img.localKey, e.target.value)}
                  className="w-full border border-sand bg-ivory/40 px-2 py-1 text-[11px] focus:border-charcoal focus:outline-none"
                />

                <div className="flex flex-wrap items-center justify-between gap-1 pt-1 border-t border-sand/60">
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={disabled || index === 0}
                      onClick={() => handleMove(index, -1)}
                      title="Move left"
                      className="p-1 border border-sand text-muted hover:text-charcoal disabled:opacity-35"
                    >
                      <ArrowLeft className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      disabled={disabled || index === images.length - 1}
                      onClick={() => handleMove(index, 1)}
                      title="Move right"
                      className="p-1 border border-sand text-muted hover:text-charcoal disabled:opacity-35"
                    >
                      <ArrowRight className="w-3 h-3" />
                    </button>
                  </div>

                  <div className="flex items-center gap-1">
                    {!img.isPrimary && (
                      <button
                        type="button"
                        disabled={disabled}
                        onClick={() => handleSetPrimary(img.localKey)}
                        title="Set as primary image"
                        className="px-1.5 py-1 border border-sand text-[10px] font-semibold uppercase text-charcoal hover:border-gold hover:text-gold-dark"
                      >
                        Primary
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={disabled}
                      onClick={() => triggerReplace(img.localKey)}
                      title="Replace image"
                      className="p-1 border border-sand text-muted hover:text-charcoal"
                    >
                      <RefreshCw className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      disabled={disabled}
                      onClick={() => handleRemove(img.localKey)}
                      title="Delete image"
                      className="p-1 border border-sand text-crimson hover:bg-red-50"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
