import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Check, Heart, Loader2, ShoppingBag, Sparkles } from 'lucide-react';
import { formatINR } from '../services/api';
import { buildCloudinarySrcSet, optimizeCloudinaryUrl } from '../utils/cloudinaryImage';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { useWishlist } from '../context/WishlistContext';

export function ProductCard({ product, hydrationStatus = 'verified' }) {
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuth();
  const { addItem } = useCart();
  const { isWishlisted, toggleWishlist } = useWishlist();

  const [primaryImgError, setPrimaryImgError] = useState(false);
  const [secondaryImgError, setSecondaryImgError] = useState(false);
  const [adding, setAdding] = useState(false);
  const [addedFeedback, setAddedFeedback] = useState(false);
  const [cartError, setCartError] = useState('');

  const isUnavailable = hydrationStatus === 'unavailable';
  const isUnverified = hydrationStatus === 'verifying' || hydrationStatus === 'unverified_error';
  const isHydratedAvailable = hydrationStatus === 'verified';

  const images = product.images || [];
  const primaryObj = images.find((img) => img.isPrimary) || images[0] || null;
  const secondaryObj = images.find((img) => img.id !== primaryObj?.id) || null;
  const primaryImage = primaryImgError ? null : primaryObj?.imageUrl;
  const secondaryImage = secondaryImgError ? null : secondaryObj?.imageUrl;
  const primaryImageSrc = primaryImage
    ? optimizeCloudinaryUrl(primaryImage, { width: 640, height: 800, crop: 'fill', gravity: 'auto' })
    : null;
  const primaryImageSrcSet = primaryImage
    ? buildCloudinarySrcSet(primaryImage, [360, 640, 800], {
        crop: 'fill',
        gravity: 'auto',
        aspectRatio: 1.25,
      })
    : undefined;
  const secondaryImageSrc = secondaryImage
    ? optimizeCloudinaryUrl(secondaryImage, { width: 640, height: 800, crop: 'fill', gravity: 'auto' })
    : null;
  const secondaryImageSrcSet = secondaryImage
    ? buildCloudinarySrcSet(secondaryImage, [360, 640, 800], {
        crop: 'fill',
        gravity: 'auto',
        aspectRatio: 1.25,
      })
    : undefined;

  const regularPrice = Number(product.price || 0);
  const salePrice = product.discountPrice ? Number(product.discountPrice) : null;
  const displayPrice = salePrice && salePrice < regularPrice ? salePrice : regularPrice;
  const discountPercent =
    salePrice && salePrice < regularPrice
      ? Math.round(((regularPrice - salePrice) / regularPrice) * 100)
      : 0;

  const stock = Number(product.stock ?? 0);
  const isOutOfStock = stock <= 0;
  const hasVariants = Array.isArray(product.variants) && product.variants.length > 0;
  const isCustom = product.category?.slug === 'customized-photo-frames';
  const showBestseller = Boolean(
    product.isBestseller || product.bestseller || (product._count?.orderItems > 0)
  );
  const saved = isWishlisted(product.id);

  const handleToggleWishlist = (event) => {
    event.preventDefault();
    event.stopPropagation();
    toggleWishlist(product);
  };

  const handleQuickAddToCart = async (event) => {
    event.preventDefault();
    event.stopPropagation();
    setCartError('');

    if (!isHydratedAvailable || isOutOfStock) return;

    if (!user) {
      navigate('/login', { state: { from: `${location.pathname}${location.search}` } });
      return;
    }

    if (hasVariants || isCustom) {
      navigate(`/products/${product.slug}`);
      return;
    }

    setAdding(true);
    try {
      await addItem({ productId: product.id, variantId: null, quantity: 1 });
      setAddedFeedback(true);
      window.setTimeout(() => setAddedFeedback(false), 1800);
    } catch (err) {
      setCartError(err.message || 'Unable to add item.');
    } finally {
      setAdding(false);
    }
  };

  const imageMedia = (
    <>
      {primaryImageSrc ? (
        <img
          src={primaryImageSrc}
          srcSet={primaryImageSrcSet}
          sizes="(min-width: 1024px) 25vw, (min-width: 768px) 33vw, 50vw"
          alt={primaryObj?.altText || product.name}
          loading="lazy"
          decoding="async"
          onError={() => setPrimaryImgError(true)}
          className={`w-full h-full object-cover transition-all duration-700 ${
            secondaryImageSrc ? 'group-hover:opacity-0 group-hover:scale-105' : 'group-hover:scale-105'
          } ${isUnavailable ? 'opacity-65 grayscale-[35%]' : ''}`}
        />
      ) : (
        <div className="w-full h-full flex items-center justify-center text-xs uppercase tracking-widest text-muted">
          No Image
        </div>
      )}
      {secondaryImageSrc && !isUnavailable && (
        <img
          src={secondaryImageSrc}
          srcSet={secondaryImageSrcSet}
          sizes="(min-width: 1024px) 25vw, (min-width: 768px) 33vw, 50vw"
          alt={secondaryObj?.altText || `${product.name} alternate view`}
          loading="lazy"
          decoding="async"
          onError={() => setSecondaryImgError(true)}
          className="absolute inset-0 w-full h-full object-cover opacity-0 transition-all duration-700 group-hover:opacity-100 group-hover:scale-105"
        />
      )}
    </>
  );

  const infoContent = (
    <>
      {product.category?.name && (
        <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted truncate">
          {product.category.name}
        </p>
      )}
      <h3 className="font-sans text-sm font-medium text-charcoal leading-snug line-clamp-2 group-hover:text-gold-dark transition-colors">
        {product.name}
      </h3>
      {isUnavailable ? (
        <p className="text-xs font-medium text-crimson pt-0.5">Currently unavailable</p>
      ) : isUnverified ? (
        <p className="text-xs text-muted pt-0.5">
          {hydrationStatus === 'verifying'
            ? 'Checking live price & availability...'
            : 'Live price unverified'}
        </p>
      ) : (
        <div className="flex items-baseline gap-2 tabular-nums pt-0.5">
          <span className="text-sm sm:text-base font-semibold text-charcoal">
            {formatINR(displayPrice)}
          </span>
          {salePrice && salePrice < regularPrice && (
            <span className="text-xs text-muted line-through">{formatINR(regularPrice)}</span>
          )}
        </div>
      )}
    </>
  );

  return (
    <article className="group flex flex-col bg-surface border border-sand/85 hover:border-charcoal/60 transition-colors">
      <div className="relative aspect-[4/5] overflow-hidden bg-sand/35">
        {isUnavailable ? (
          <div className="block w-full h-full">{imageMedia}</div>
        ) : (
          <Link to={`/products/${product.slug}`} className="block w-full h-full">
            {imageMedia}
          </Link>
        )}

        {/* Data-backed Indicators */}
        <div className="absolute top-2.5 left-2.5 flex flex-col items-start gap-1.5 pointer-events-none">
          {isUnavailable ? (
            <span className="bg-charcoal/90 text-white text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5">
              Unavailable
            </span>
          ) : isUnverified ? (
            <span className="bg-ivory/95 border border-sand text-muted text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5">
              {hydrationStatus === 'verifying' ? 'Checking...' : 'Unverified'}
            </span>
          ) : (
            <>
              {discountPercent > 0 && (
                <span className="bg-crimson text-white text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 tabular-nums">
                  {discountPercent}% OFF
                </span>
              )}
              {showBestseller && (
                <span className="bg-gold text-white text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5">
                  Bestseller
                </span>
              )}
              {isCustom && (
                <span className="bg-charcoal/90 text-white text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 inline-flex items-center gap-1">
                  <Sparkles className="w-2.5 h-2.5 text-gold" aria-hidden="true" /> Custom
                </span>
              )}
              {isOutOfStock ? (
                <span className="bg-charcoal/90 text-white text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5">
                  Out of Stock
                </span>
              ) : stock <= 5 ? (
                <span className="bg-ivory/95 border border-sand text-crimson text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 tabular-nums">
                  Only {stock} left
                </span>
              ) : null}
            </>
          )}
        </div>

        {/* Wishlist Action */}
        <button
          type="button"
          onClick={handleToggleWishlist}
          aria-label={saved ? `Remove ${product.name} from wishlist` : `Save ${product.name} to wishlist`}
          aria-pressed={saved}
          className={`absolute top-2.5 right-2.5 w-8 h-8 rounded-full flex items-center justify-center border transition-colors ${
            saved
              ? 'bg-surface border-crimson/30 text-crimson'
              : 'bg-surface/90 border-sand text-charcoal/75 hover:text-charcoal hover:border-charcoal'
          }`}
        >
          <Heart className={`w-4 h-4 ${saved ? 'fill-crimson' : ''}`} />
        </button>
      </div>

      {/* Product Details + Quick Action */}
      <div className="p-3.5 sm:p-4 flex flex-col flex-1 justify-between gap-3">
        {isUnavailable ? (
          <div className="space-y-1.5 block">{infoContent}</div>
        ) : (
          <Link to={`/products/${product.slug}`} className="space-y-1.5 block">
            {infoContent}
          </Link>
        )}

        <div className="pt-2.5 border-t border-sand/75 space-y-1.5">
          {cartError && <p className="text-[11px] text-crimson leading-tight">{cartError}</p>}
          {isUnavailable ? (
            <button
              type="button"
              disabled
              className="w-full py-2 px-3 text-[11px] font-semibold uppercase tracking-[0.14em] border border-sand bg-ivory text-muted cursor-not-allowed"
            >
              Currently Unavailable
            </button>
          ) : isUnverified ? (
            <button
              type="button"
              disabled
              className="w-full py-2 px-3 text-[11px] font-semibold uppercase tracking-[0.14em] border border-sand bg-ivory text-muted cursor-not-allowed"
            >
              {hydrationStatus === 'verifying' ? 'Checking Availability' : 'Price Check Failed'}
            </button>
          ) : isOutOfStock ? (
            <button
              type="button"
              disabled
              className="w-full py-2 px-3 text-[11px] font-semibold uppercase tracking-[0.14em] border border-sand bg-ivory text-muted cursor-not-allowed"
            >
              Out of Stock
            </button>
          ) : hasVariants || isCustom ? (
            <Link
              to={`/products/${product.slug}`}
              className="w-full py-2 px-3 text-[11px] font-semibold uppercase tracking-[0.14em] border border-charcoal text-charcoal hover:bg-charcoal hover:text-white transition-colors inline-flex items-center justify-center gap-1.5"
            >
              <ShoppingBag className="w-3.5 h-3.5" />
              {isCustom ? 'Personalize Frame' : 'Select Options'}
            </Link>
          ) : (
            <button
              type="button"
              disabled={adding}
              onClick={handleQuickAddToCart}
              className={`w-full py-2 px-3 text-[11px] font-semibold uppercase tracking-[0.14em] transition-colors inline-flex items-center justify-center gap-1.5 ${
                addedFeedback
                  ? 'bg-forest text-white'
                  : 'bg-charcoal text-white hover:bg-graphite'
              } disabled:opacity-50`}
            >
              {adding ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : addedFeedback ? (
                <Check className="w-3.5 h-3.5" />
              ) : (
                <ShoppingBag className="w-3.5 h-3.5" />
              )}
              {adding ? 'Adding...' : addedFeedback ? 'Added to Cart' : 'Add to Cart'}
            </button>
          )}
        </div>
      </div>
    </article>
  );
}
