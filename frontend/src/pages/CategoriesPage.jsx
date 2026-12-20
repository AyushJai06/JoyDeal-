import { useFetch } from '../hooks/useFetch';
import { categoryService } from '../services/categoryService';
import { CategoryCard } from '../components/CategoryCard';
import { LoadingSpinner } from '../components/LoadingSpinner';
import { ErrorMessage } from '../components/ErrorMessage';

export function CategoriesPage() {
  const { data: categories, loading, error, refetch } = useFetch(() => categoryService.getAll(), []);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 space-y-10">
      <div className="max-w-2xl">
        <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-gold-dark mb-1">
          Explore by Format
        </p>
        <h1 className="font-serif text-4xl sm:text-6xl font-medium">Product Categories</h1>
        <p className="text-sm text-muted mt-2 leading-relaxed">
          From customized heirloom frames and motivational wall art to collector postcards, room wallpapers, and commercial banners.
        </p>
      </div>

      {loading && <LoadingSpinner label="Loading categories..." />}
      {error && <ErrorMessage message={error} onRetry={refetch} />}
      {!loading && !error && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {(categories || []).map((cat) => (
            <div key={cat.id} className="bg-surface border border-sand p-4 space-y-3">
              <CategoryCard category={cat} />
              <p className="text-xs text-muted leading-relaxed">{cat.description}</p>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-gold-dark">
                {cat._count?.products ?? 0} Active Product(s)
              </p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
