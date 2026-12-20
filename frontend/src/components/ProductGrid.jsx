import { ProductCard } from './ProductCard';

export function ProductGrid({ products = [], emptyMessage = 'No products found.' }) {
  if (products.length === 0) {
    return (
      <div className="border border-sand bg-surface py-16 px-4 text-center">
        <p className="font-serif text-3xl text-charcoal mb-2">{emptyMessage}</p>
        <p className="text-sm text-muted">Try adjusting your search or category filter.</p>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-5 sm:gap-6">
      {products.map((product) => (
        <ProductCard key={product.id} product={product} />
      ))}
    </div>
  );
}
