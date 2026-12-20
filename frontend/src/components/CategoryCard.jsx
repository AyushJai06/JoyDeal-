import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';

export function CategoryCard({ category }) {
  return (
    <Link to={`/shop?category=${category.slug}`} className="group block">
      <div className="relative aspect-[3/4] overflow-hidden bg-sand/40 mb-3">
        {category.image ? (
          <img
            src={category.image}
            alt={category.name}
            loading="lazy"
            className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center text-xs text-muted uppercase tracking-widest">
            {category.name}
          </div>
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-charcoal/70 via-charcoal/10 to-transparent" />
        <div className="absolute inset-x-4 bottom-4 text-white">
          <h3 className="font-serif text-xl sm:text-2xl font-medium leading-tight">
            {category.name}
          </h3>
          <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-[0.18em] text-gold mt-1">
            Explore <ArrowRight className="w-3 h-3" />
          </span>
        </div>
      </div>
    </Link>
  );
}
