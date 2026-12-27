import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Heart, Trash2 } from 'lucide-react';
import { useWishlist } from '../context/WishlistContext';
import { useFetch } from '../hooks/useFetch';
import { productService } from '../services/productService';
import { ProductCard } from '../components/ProductCard';

export function WishlistPage() {
  const { items, clearWishlist } = useWishlist();
  const { data: catalogResult } = useFetch(
    () => productService.getAll({ limit: 50, sort: 'newest' }),
    []
  );

  // Hydrate saved snapshots with live backend catalog pricing/stock when available
  const resolvedItems = useMemo(() => {
    const liveMap = new Map(
      (catalogResult?.items || []).map((product) => [product.id, product])
    );
    return items.map((item) => liveMap.get(item.id) || item);
  }, [catalogResult, items]);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-8">
      <div className="border-b border-sand pb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-gold-dark">
            Saved Artwork
          </p>
          <h1 className="font-serif text-4xl sm:text-5xl font-medium mt-1">
            Wishlist ({items.length})
          </h1>
        </div>
        {items.length > 0 && (
          <button
            type="button"
            onClick={clearWishlist}
            className="text-xs font-semibold uppercase tracking-wider text-crimson hover:underline inline-flex items-center gap-1.5"
          >
            <Trash2 className="w-3.5 h-3.5" /> Clear Wishlist
          </button>
        )}
      </div>

      {items.length === 0 ? (
        <div className="bg-surface border border-sand py-20 px-4 text-center space-y-4">
          <Heart className="w-9 h-9 text-gold mx-auto" />
          <h2 className="font-serif text-3xl text-charcoal">Your wishlist is empty</h2>
          <p className="text-sm text-muted max-w-md mx-auto">
            Save your favourite frames, prints, postcards, or wallpapers to compare pieces before ordering.
          </p>
          <Link to="/shop" className="btn-primary">
            Explore Catalog <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-5 sm:gap-6">
          {resolvedItems.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      )}
    </div>
  );
}
