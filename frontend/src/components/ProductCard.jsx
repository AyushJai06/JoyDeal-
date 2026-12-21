import { Link } from 'react-router-dom';
import { Sparkles } from 'lucide-react';
import { formatINR } from '../services/api';

export function ProductCard({ product }) {
  const images = product.images || [];
  const primaryObj = images.find((img) => img.isPrimary) || images[0] || null;
  const secondaryObj = images.find((img) => img.id !== primaryObj?.id) || null;
  const primaryImage = primaryObj?.imageUrl;
  const secondaryImage = secondaryObj?.imageUrl;

  const regularPrice = Number(product.price || 0);
  const salePrice = product.discountPrice ? Number(product.discountPrice) : null;
  const displayPrice = salePrice && salePrice < regularPrice ? salePrice : regularPrice;
  const discountPercent =
    salePrice && salePrice < regularPrice
      ? Math.round(((regularPrice - salePrice) / regularPrice) * 100)
      : 0;

  const isCustom = product.category?.slug === 'customized-photo-frames';

  return (
    <Link to={`/products/${product.slug}`} className="group block">
      <div className="relative aspect-[4/5] overflow-hidden bg-sand/40 mb-3">
        {primaryImage ? (
          <img
            src={primaryImage}
            alt={primaryObj?.altText || product.name}
            loading="lazy"
            className={`w-full h-full object-cover transition-all duration-700 ${
              secondaryImage ? 'group-hover:opacity-0 group-hover:scale-105' : 'group-hover:scale-105'
            }`}
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center text-xs uppercase tracking-widest text-muted">
            No Image
          </div>
        )}
        {secondaryImage && (
          <img
            src={secondaryImage}
            alt={secondaryObj?.altText || `${product.name} styled preview`}
            loading="lazy"
            className="absolute inset-0 w-full h-full object-cover opacity-0 transition-all duration-700 group-hover:opacity-100 group-hover:scale-105"
          />
        )}

        <div className="absolute top-2.5 left-2.5 flex flex-col gap-1.5">
          {discountPercent > 0 && (
            <span className="bg-crimson text-white text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5">
              {discountPercent}% OFF
            </span>
          )}
          {isCustom && (
            <span className="bg-charcoal/90 text-white text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 inline-flex items-center gap-1">
              <Sparkles className="w-2.5 h-2.5 text-gold" /> Custom
            </span>
          )}
        </div>

        <div className="hidden md:block absolute inset-x-3 bottom-3 translate-y-2 opacity-0 group-hover:translate-y-0 group-hover:opacity-100 transition-all duration-300">
          <span className="btn-primary w-full py-2.5">View Details</span>
        </div>
      </div>

      <div className="space-y-1">
        {product.category?.name && (
          <p className="text-[11px] uppercase tracking-wider text-muted">{product.category.name}</p>
        )}
        <h3 className="font-sans text-sm font-medium text-charcoal leading-snug line-clamp-2 group-hover:text-gold-dark transition-colors">
          {product.name}
        </h3>
        <div className="flex items-baseline gap-2 tabular-nums">
          <span className="text-sm font-semibold text-charcoal">{formatINR(displayPrice)}</span>
          {salePrice && salePrice < regularPrice && (
            <span className="text-xs text-muted line-through">{formatINR(regularPrice)}</span>
          )}
        </div>
      </div>
    </Link>
  );
}
