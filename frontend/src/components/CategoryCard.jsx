import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Frame } from 'lucide-react';
import { buildCloudinarySrcSet, optimizeCloudinaryUrl } from '../utils/cloudinaryImage';

export function CategoryCard({ category }) {
  const [imgFailed, setImgFailed] = useState(false);
  const showImage = Boolean(category.image) && !imgFailed;
  const productCount = category._count?.products;
  const categoryImageSrc = showImage
    ? optimizeCloudinaryUrl(category.image, { width: 640, height: 800, crop: 'fill', gravity: 'auto' })
    : null;
  const categoryImageSrcSet = showImage
    ? buildCloudinarySrcSet(category.image, [360, 640, 800], {
        crop: 'fill',
        gravity: 'auto',
        aspectRatio: 1.25,
      })
    : undefined;

  return (
    <Link
      to={`/shop?category=${category.slug}`}
      className="group block border border-sand/80 bg-surface hover:border-charcoal transition-colors"
    >
      <div className="relative aspect-[4/5] overflow-hidden bg-sand/35">
        {categoryImageSrc ? (
          <img
            src={categoryImageSrc}
            srcSet={categoryImageSrcSet}
            sizes="(min-width: 1024px) 20vw, (min-width: 640px) 33vw, 50vw"
            alt={category.name}
            loading="lazy"
            decoding="async"
            onError={() => setImgFailed(true)}
            className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105"
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center p-5 text-center bg-gradient-to-b from-ivory to-sand/60">
            <div className="w-12 h-12 border border-gold/50 bg-surface flex items-center justify-center mb-3">
              <Frame className="w-5 h-5 text-gold-dark" aria-hidden="true" />
            </div>
            <span className="font-serif text-lg text-charcoal leading-snug">
              {category.name}
            </span>
          </div>
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-charcoal/85 via-charcoal/30 to-transparent" />
        <div className="absolute inset-x-4 bottom-4 text-white space-y-1">
          <h3 className="font-serif text-xl sm:text-2xl font-medium leading-tight">
            {category.name}
          </h3>
          <div className="flex items-center justify-between gap-2 pt-0.5">
            <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-[0.18em] text-gold">
              Explore <ArrowRight className="w-3 h-3 transition-transform group-hover:translate-x-0.5" />
            </span>
            {productCount !== undefined && productCount > 0 && (
              <span className="text-[10px] uppercase tracking-wider text-white/75 tabular-nums">
                {productCount} {productCount === 1 ? 'piece' : 'pieces'}
              </span>
            )}
          </div>
        </div>
      </div>
    </Link>
  );
}
