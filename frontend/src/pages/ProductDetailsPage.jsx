import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  CheckCircle2,
  ImagePlus,
  Loader2,
  Minus,
  Plus,
  ShoppingBag,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useFetch } from '../hooks/useFetch';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { productService } from '../services/productService';
import { cartService } from '../services/cartService';
import { formatINR } from '../services/api';
import { buildCloudinarySrcSet, optimizeCloudinaryUrl } from '../utils/cloudinaryImage';
import { FormattedDescription } from '../components/FormattedDescription';
import { LoadingSpinner } from '../components/LoadingSpinner';
import { ErrorMessage } from '../components/ErrorMessage';

const FRAME_SIZE_PRESETS = ['A4 (8x12 in)', 'A3 (12x18 in)', '12x16 in', '16x24 in', '8x8 in Square'];
const ORIENTATIONS = ['PORTRAIT', 'LANDSCAPE', 'SQUARE'];
const MAX_CUSTOM_BYTES = 4 * 1024 * 1024;
const ALLOWED_CUSTOM_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/avif'];

export function ProductDetailsPage() {
  const { slug } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuth();
  const { addItem } = useCart();

  const { data: product, loading, error, refetch } = useFetch(
    ({ signal }) => productService.getBySlugOrId(slug, { signal }),
    [slug]
  );

  const [selectedImage, setSelectedImage] = useState(0);
  const [selectedVariantId, setSelectedVariantId] = useState('');
  const [quantity, setQuantity] = useState(1);

  // Customization state (for customized photo frames)
  const [includeCustomization, setIncludeCustomization] = useState(true);
  const [frameSize, setFrameSize] = useState('A4 (8x12 in)');
  const [orientation, setOrientation] = useState('PORTRAIT');
  const [customText, setCustomText] = useState('');
  const [instructions, setInstructions] = useState('');
  const [customPhotoFile, setCustomPhotoFile] = useState(null);
  const [customPhotoPreview, setCustomPhotoPreview] = useState('');

  const [adding, setAdding] = useState(false);
  const [cartMsg, setCartMsg] = useState('');
  const [cartErr, setCartErr] = useState('');

  const fileInputRef = useRef(null);

  useEffect(() => {
    setSelectedImage(0);
    setSelectedVariantId(product?.variants?.[0]?.id || '');
    setQuantity(1);
    setIncludeCustomization(true);
    setFrameSize('A4 (8x12 in)');
    setOrientation('PORTRAIT');
    setCustomText('');
    setInstructions('');
    setCustomPhotoFile(null);
    setCustomPhotoPreview('');
    setCartMsg('');
    setCartErr('');
  }, [product?.id]);

  useEffect(() => {
    return () => {
      if (customPhotoPreview) URL.revokeObjectURL(customPhotoPreview);
    };
  }, [customPhotoPreview]);

  if (loading) return <LoadingSpinner label="Loading product details..." />;
  if (error) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16">
        <ErrorMessage message={error} onRetry={refetch} />
      </div>
    );
  }
  if (!product) return null;

  const images = product.images || [];
  const activeVariant = product.variants?.find((v) => v.id === selectedVariantId);
  const basePrice =
    product.discountPrice !== null &&
    product.discountPrice !== undefined &&
    Number(product.discountPrice) < Number(product.price)
      ? Number(product.discountPrice)
      : Number(product.price);
  const addon = Number(activeVariant?.additionalPrice || 0);
  const finalPrice = basePrice + addon;
  const mrpPrice = Number(product.price) + addon;
  const maxStock = activeVariant
    ? Math.min(Number(product.stock || 0), Number(activeVariant.stock || 0))
    : Number(product.stock || 0);
  const isCustomFrame = product.category?.slug === 'customized-photo-frames';

  const handleSelectCustomPhoto = (e) => {
    setCartErr('');
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (!ALLOWED_CUSTOM_TYPES.includes(file.type)) {
      setCartErr('Custom photo must be JPEG, PNG, WebP, or AVIF.');
      return;
    }
    if (file.size === 0 || file.size > MAX_CUSTOM_BYTES) {
      setCartErr('Custom photo must be 4 MB or smaller.');
      return;
    }
    if (customPhotoPreview) URL.revokeObjectURL(customPhotoPreview);
    setCustomPhotoFile(file);
    setCustomPhotoPreview(URL.createObjectURL(file));
  };

  const clearCustomPhoto = () => {
    if (customPhotoPreview) URL.revokeObjectURL(customPhotoPreview);
    setCustomPhotoFile(null);
    setCustomPhotoPreview('');
  };

  const handleAddToCart = async () => {
    setCartErr('');
    setCartMsg('');

    if (!user) {
      navigate('/login', { state: { from: `${location.pathname}${location.search}` } });
      return;
    }

    if (maxStock <= 0) {
      setCartErr('This item is currently out of stock.');
      return;
    }

    if (isCustomFrame && includeCustomization && !frameSize.trim()) {
      setCartErr('Please enter or select a frame size.');
      return;
    }

    setAdding(true);
    let uploadedPublicId = null;

    try {
      let customizationPayload = undefined;
      if (isCustomFrame && includeCustomization) {
        let imageUrl = null;
        if (customPhotoFile) {
          const uploaded = await cartService.uploadCustomizationImage(customPhotoFile);
          imageUrl = uploaded.imageUrl;
          uploadedPublicId = uploaded.publicId;
        }
        customizationPayload = {
          frameSize: frameSize.trim(),
          orientation,
          customText: customText.trim() || null,
          instructions: instructions.trim() || null,
          imageUrl,
          publicId: uploadedPublicId,
        };
      }

      await addItem({
        productId: product.id,
        variantId: activeVariant?.id || null,
        quantity,
        ...(customizationPayload ? { customization: customizationPayload } : {}),
      });

      setCartMsg('Added to your shopping cart.');
      clearCustomPhoto();
      setCustomText('');
      setInstructions('');
    } catch (err) {
      if (uploadedPublicId) {
        await cartService.cleanupCustomizationImage(uploadedPublicId).catch(() => {});
      }
      setCartErr(err.message || 'Could not add item to cart.');
    } finally {
      setAdding(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-10">
      <nav
        aria-label="Breadcrumb"
        className="text-xs text-muted flex flex-wrap items-center gap-x-1.5 gap-y-1 leading-relaxed"
      >
        <Link to="/" className="hover:text-charcoal whitespace-nowrap">
          Home
        </Link>
        <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
          <span aria-hidden="true">/</span>
          <Link to="/shop" className="hover:text-charcoal">
            Shop
          </Link>
        </span>
        {product.category && (
          <span className="inline-flex items-center gap-1.5 max-w-full">
            <span aria-hidden="true" className="shrink-0">/</span>
            <Link
              to={`/shop?category=${product.category.slug}`}
              className="hover:text-charcoal sm:whitespace-nowrap"
            >
              {product.category.name}
            </Link>
          </span>
        )}
        <span className="inline-flex items-center gap-1.5 min-w-0 max-w-full">
          <span aria-hidden="true" className="shrink-0">/</span>
          <span className="text-charcoal truncate">{product.name}</span>
        </span>
      </nav>

      <div className="grid lg:grid-cols-2 gap-10 lg:gap-14">
        <div className="space-y-3">
          <div className="aspect-[4/5] bg-sand/35 overflow-hidden">
            {images[selectedImage]?.imageUrl ? (
              <img
                src={optimizeCloudinaryUrl(images[selectedImage].imageUrl, {
                  width: 1200,
                  crop: 'limit',
                })}
                srcSet={buildCloudinarySrcSet(images[selectedImage].imageUrl, [600, 900, 1200], {
                  crop: 'limit',
                })}
                sizes="(min-width: 1024px) 50vw, 100vw"
                alt={images[selectedImage].altText || product.name}
                loading="eager"
                fetchpriority="high"
                decoding="async"
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center text-muted text-xs uppercase tracking-widest">
                No Image
              </div>
            )}
          </div>
          {images.length > 1 && (
            <div className="flex flex-wrap gap-3">
              {images.map((img, idx) => (
                <button
                  key={img.id || `${img.imageUrl}-${idx}`}
                  type="button"
                  onClick={() => setSelectedImage(idx)}
                  className={`w-20 h-24 overflow-hidden border-2 transition-opacity ${
                    selectedImage === idx
                      ? 'border-charcoal opacity-100'
                      : 'border-transparent opacity-70 hover:opacity-100'
                  }`}
                >
                  <img
                    src={optimizeCloudinaryUrl(img.imageUrl, {
                      width: 200,
                      height: 240,
                      crop: 'fill',
                      gravity: 'auto',
                    })}
                    alt={img.altText || `${product.name} thumbnail ${idx + 1}`}
                    loading="lazy"
                    decoding="async"
                    className="w-full h-full object-cover"
                  />
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="space-y-6">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-gold-dark">
              {product.category?.name}
            </p>
            <h1 className="font-serif text-4xl sm:text-5xl font-medium mt-1 leading-tight">
              {product.name}
            </h1>
            <p className="text-xs text-muted mt-2 font-mono">SKU: {product.sku}</p>
          </div>

          <div className="flex items-baseline gap-3 border-b border-sand pb-5 tabular-nums">
            <span className="text-3xl font-semibold text-charcoal">{formatINR(finalPrice)}</span>
            {product.discountPrice && Number(product.discountPrice) < Number(product.price) && (
              <span className="text-lg text-muted line-through">{formatINR(mrpPrice)}</span>
            )}
            <span
              className={`ml-auto text-xs font-semibold inline-flex items-center gap-1 ${
                maxStock > 0 ? 'text-forest' : 'text-crimson'
              }`}
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              {maxStock > 0 ? `In Stock (${maxStock})` : 'Out of Stock'}
            </span>
          </div>

          <FormattedDescription text={product.description} />

          {product.variants?.length > 0 && (
            <div className="space-y-2.5">
              <p className="field-label">Select Variant</p>
              <div className="flex flex-wrap gap-2">
                {product.variants.map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => {
                      setSelectedVariantId(v.id);
                      setQuantity(1);
                    }}
                    className={`border px-3.5 py-2 text-xs transition-colors ${
                      selectedVariantId === v.id
                        ? 'bg-charcoal text-white border-charcoal'
                        : 'bg-surface border-sand hover:border-charcoal'
                    }`}
                  >
                    {v.name}: {v.value}
                    {Number(v.additionalPrice) > 0 ? ` (+${formatINR(v.additionalPrice)})` : ''}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Custom Frame Configuration */}
          {isCustomFrame && (
            <div className="border border-gold/40 bg-gold-soft/30 p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold uppercase tracking-wider text-charcoal flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-gold-dark" /> Customize Your Frame
                </p>
                <label className="text-xs text-muted flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeCustomization}
                    onChange={(e) => setIncludeCustomization(e.target.checked)}
                    className="accent-charcoal"
                  />
                  Include customization
                </label>
              </div>

              {includeCustomization && (
                <div className="space-y-3">
                  <div className="grid sm:grid-cols-2 gap-3">
                    <div>
                      <label className="field-label">Frame Size</label>
                      <select
                        value={FRAME_SIZE_PRESETS.includes(frameSize) ? frameSize : 'Custom'}
                        onChange={(e) =>
                          setFrameSize(e.target.value === 'Custom' ? '' : e.target.value)
                        }
                        className="input-field text-xs"
                      >
                        {FRAME_SIZE_PRESETS.map((sz) => (
                          <option key={sz} value={sz}>
                            {sz}
                          </option>
                        ))}
                        <option value="Custom">Custom Size</option>
                      </select>
                      {!FRAME_SIZE_PRESETS.includes(frameSize) && (
                        <input
                          placeholder="e.g. 18x24 in"
                          value={frameSize}
                          onChange={(e) => setFrameSize(e.target.value)}
                          className="input-field text-xs mt-2"
                        />
                      )}
                    </div>

                    <div>
                      <label className="field-label">Orientation</label>
                      <select
                        value={orientation}
                        onChange={(e) => setOrientation(e.target.value)}
                        className="input-field text-xs"
                      >
                        {ORIENTATIONS.map((ori) => (
                          <option key={ori} value={ori}>
                            {ori}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="field-label">Personalized Caption / Quote (optional)</label>
                    <input
                      maxLength={150}
                      placeholder="e.g. Forever & Always · 22 Dec 2026"
                      value={customText}
                      onChange={(e) => setCustomText(e.target.value)}
                      className="input-field text-xs"
                    />
                  </div>

                  <div>
                    <label className="field-label">Special Instructions (optional)</label>
                    <textarea
                      rows={2}
                      maxLength={500}
                      placeholder="Border width, matte preference, cropping guidance..."
                      value={instructions}
                      onChange={(e) => setInstructions(e.target.value)}
                      className="input-field text-xs"
                    />
                  </div>

                  <div className="space-y-2">
                    <label className="field-label">Upload Your Photo (optional · Max 4 MB)</label>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept={ALLOWED_CUSTOM_TYPES.join(',')}
                      onChange={handleSelectCustomPhoto}
                      className="hidden"
                    />
                    {customPhotoPreview ? (
                      <div className="flex items-center gap-3 border border-sand bg-surface p-2.5">
                        <img
                          src={customPhotoPreview}
                          alt="Custom frame preview"
                          className="w-16 h-16 object-cover border border-sand shrink-0"
                        />
                        <div className="flex-1 min-w-0 text-xs">
                          <p className="font-medium truncate">{customPhotoFile?.name}</p>
                          <p className="text-muted text-[11px]">
                            Uploads securely to Cloudinary when added to cart
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={clearCustomPhoto}
                          className="p-1.5 text-crimson hover:bg-red-50 border border-sand"
                          title="Remove photo"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="btn-outline py-2 px-4 text-[11px]"
                      >
                        <ImagePlus className="w-3.5 h-3.5" /> Choose Photo (JPEG, PNG, WebP, AVIF)
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Quantity & Add to Cart */}
          <div className="space-y-3 pt-2">
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center border border-sand bg-surface">
                <button
                  type="button"
                  disabled={adding || quantity <= 1}
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  className="p-3 text-charcoal hover:bg-ivory disabled:opacity-40"
                  aria-label="Decrease quantity"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <span className="px-4 text-sm font-semibold tabular-nums">{quantity}</span>
                <button
                  type="button"
                  disabled={adding || quantity >= maxStock}
                  onClick={() => setQuantity((q) => Math.min(Math.max(1, maxStock), q + 1))}
                  className="p-3 text-charcoal hover:bg-ivory disabled:opacity-40"
                  aria-label="Increase quantity"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>

              <button
                type="button"
                disabled={adding || maxStock <= 0}
                onClick={handleAddToCart}
                className="btn-primary flex-1 py-3.5"
              >
                {adding ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShoppingBag className="w-4 h-4" />}
                {maxStock <= 0
                  ? 'Out of Stock'
                  : adding
                    ? 'Adding to Cart...'
                    : user
                      ? 'Add to Cart'
                      : 'Sign In to Add to Cart'}
              </button>
            </div>

            <p className="text-[11px] text-muted">
              Free delivery on Prepaid orders above ₹499 &amp; COD orders of ₹699+ · ₹49 delivery otherwise · Cash on Delivery available
            </p>
          </div>

          {cartErr && <ErrorMessage message={cartErr} />}

          {cartMsg && (
            <div className="border border-forest/30 bg-green-50/80 px-4 py-3 text-xs text-forest flex flex-wrap items-center justify-between gap-3">
              <span className="font-medium">{cartMsg}</span>
              <div className="flex items-center gap-3">
                <Link to="/cart" className="underline font-semibold text-charcoal">
                  View Cart
                </Link>
                <Link to="/checkout" className="btn-primary py-1.5 px-3 text-[11px]">
                  Checkout
                </Link>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
