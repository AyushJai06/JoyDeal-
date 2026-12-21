import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { CheckCircle2, Info, Package, Sparkles } from 'lucide-react';
import { useFetch } from '../hooks/useFetch';
import { productService } from '../services/productService';
import { formatINR } from '../services/api';
import { LoadingSpinner } from '../components/LoadingSpinner';
import { ErrorMessage } from '../components/ErrorMessage';

export function ProductDetailsPage() {
  const { slug } = useParams();
  const { data: product, loading, error, refetch } = useFetch(
    () => productService.getBySlugOrId(slug),
    [slug]
  );

  const [selectedImage, setSelectedImage] = useState(0);
  const [selectedVariantId, setSelectedVariantId] = useState('');

  useEffect(() => {
    setSelectedImage(0);
    setSelectedVariantId(product?.variants?.[0]?.id || '');
  }, [product?.id]);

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
  const basePrice = Number(product.discountPrice || product.price);
  const addon = Number(activeVariant?.additionalPrice || 0);
  const finalPrice = basePrice + addon;
  const mrpPrice = Number(product.price) + addon;
  const isCustomFrame = product.category?.slug === 'customized-photo-frames';

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-10">
      <nav className="text-xs text-muted flex items-center gap-2">
        <Link to="/" className="hover:text-charcoal">Home</Link>
        <span>/</span>
        <Link to="/shop" className="hover:text-charcoal">Shop</Link>
        {product.category && (
          <>
            <span>/</span>
            <Link to={`/shop?category=${product.category.slug}`} className="hover:text-charcoal">
              {product.category.name}
            </Link>
          </>
        )}
        <span>/</span>
        <span className="text-charcoal truncate">{product.name}</span>
      </nav>

      <div className="grid lg:grid-cols-2 gap-10 lg:gap-14">
        <div className="space-y-3">
          <div className="aspect-[4/5] bg-sand/35 overflow-hidden">
            {images[selectedImage]?.imageUrl ? (
              <img
                src={images[selectedImage].imageUrl}
                alt={images[selectedImage].altText || product.name}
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
                    src={img.imageUrl}
                    alt={img.altText || `${product.name} thumbnail ${idx + 1}`}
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
            {product.discountPrice && (
              <span className="text-lg text-muted line-through">{formatINR(mrpPrice)}</span>
            )}
            <span
              className={`ml-auto text-xs font-semibold inline-flex items-center gap-1 ${
                product.stock > 0 ? 'text-forest' : 'text-crimson'
              }`}
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              {product.stock > 0 ? `In Stock (${product.stock})` : 'Out of Stock'}
            </span>
          </div>

          <p className="text-sm text-muted leading-relaxed">{product.description}</p>

          {product.variants?.length > 0 && (
            <div className="space-y-2.5">
              <p className="field-label">Available Variants</p>
              <div className="flex flex-wrap gap-2">
                {product.variants.map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => setSelectedVariantId(v.id)}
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

          {isCustomFrame && (
            <div className="border border-gold/40 bg-gold-soft/50 p-4 text-xs space-y-1.5">
              <p className="font-semibold text-charcoal flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-gold-dark" /> Customization Support Planned
              </p>
              <p className="text-muted">
                The PostgreSQL <code>Customization</code> model is ready for customer image uploads, frame sizes, orientation, and custom text. Interactive upload endpoints will be enabled in the next phase.
              </p>
            </div>
          )}

          {/* Honest Foundation Notice instead of fake cart mutation */}
          <div className="border border-sand bg-surface p-4 flex items-start gap-3 text-xs text-muted">
            <Info className="w-4 h-4 text-gold shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="font-semibold text-charcoal">Foundation Phase Notice</p>
              <p>
                Cart, Checkout, and Payment APIs are currently scaffolded as <code>HTTP 501</code> placeholders while Authentication, Products, and Categories CRUD are live against PostgreSQL.
              </p>
            </div>
          </div>

          <Link to="/cart" className="btn-outline w-full">
            <Package className="w-4 h-4" /> View Cart Module Status
          </Link>
        </div>
      </div>
    </div>
  );
}
