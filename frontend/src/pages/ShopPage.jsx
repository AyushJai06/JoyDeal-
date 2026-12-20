import { useSearchParams } from 'react-router-dom';
import { useFetch } from '../hooks/useFetch';
import { categoryService } from '../services/categoryService';
import { productService } from '../services/productService';
import { ProductGrid } from '../components/ProductGrid';
import { SearchBar } from '../components/SearchBar';
import { LoadingSpinner } from '../components/LoadingSpinner';
import { ErrorMessage } from '../components/ErrorMessage';

export function ShopPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const category = searchParams.get('category') || '';
  const search = searchParams.get('search') || '';
  const sort = searchParams.get('sort') || 'newest';

  const { data: categories } = useFetch(() => categoryService.getAll(), []);
  const { data, loading, error, refetch } = useFetch(
    () => productService.getAll({ category, search, sort, limit: 24 }),
    [category, search, sort]
  );

  const updateFilter = (key, value) => {
    const next = new URLSearchParams(searchParams);
    if (value) next.set(key, value);
    else next.delete(key);
    setSearchParams(next);
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-8">
      <div className="border-b border-sand pb-6 flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-gold-dark mb-1">
            Catalog
          </p>
          <h1 className="font-serif text-4xl sm:text-5xl font-medium capitalize">
            {category ? category.replace(/-/g, ' ') : search ? `Results for “${search}”` : 'Shop All'}
          </h1>
          <p className="text-sm text-muted mt-1">{data?.pagination?.total ?? 0} product(s)</p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="w-full sm:w-72">
            <SearchBar
              initialValue={search}
              onSearch={(q) => updateFilter('search', q)}
              placeholder="Filter by title or SKU..."
            />
          </div>
          <select
            value={sort}
            onChange={(e) => updateFilter('sort', e.target.value)}
            className="input-field py-2.5 text-xs w-44"
          >
            <option value="newest">Sort: Newest</option>
            <option value="price_asc">Price: Low to High</option>
            <option value="price_desc">Price: High to Low</option>
            <option value="name_asc">Name: A to Z</option>
          </select>
        </div>
      </div>

      {/* Category Pills */}
      <div className="flex flex-wrap gap-2">
        <button
          onClick={() => updateFilter('category', '')}
          className={`px-4 py-2 text-xs font-semibold uppercase tracking-wider border transition-colors ${
            !category ? 'bg-charcoal text-white border-charcoal' : 'bg-surface border-sand text-muted hover:border-charcoal'
          }`}
        >
          All Categories
        </button>
        {(categories || []).map((cat) => (
          <button
            key={cat.id}
            onClick={() => updateFilter('category', cat.slug)}
            className={`px-4 py-2 text-xs font-semibold uppercase tracking-wider border transition-colors ${
              category === cat.slug
                ? 'bg-charcoal text-white border-charcoal'
                : 'bg-surface border-sand text-muted hover:border-charcoal'
            }`}
          >
            {cat.name}
          </button>
        ))}
      </div>

      {loading && <LoadingSpinner label="Loading products..." />}
      {error && <ErrorMessage message={error} onRetry={refetch} />}
      {!loading && !error && <ProductGrid products={data?.items || []} />}
    </div>
  );
}
