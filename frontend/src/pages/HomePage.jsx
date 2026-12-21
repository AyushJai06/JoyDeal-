import { Link } from 'react-router-dom';
import { Award, Frame, ShieldCheck, Star, Truck, Sparkles } from 'lucide-react';
import { useFetch } from '../hooks/useFetch';
import { categoryService } from '../services/categoryService';
import { productService } from '../services/productService';
import { HeroBanner } from '../components/HeroBanner';
import { CategoryCard } from '../components/CategoryCard';
import { ProductGrid } from '../components/ProductGrid';
import { PromotionalBanner } from '../components/PromotionalBanner';
import { LoadingSpinner } from '../components/LoadingSpinner';
import { ErrorMessage } from '../components/ErrorMessage';

const TESTIMONIALS = [
  {
    name: 'Ananya Verma',
    city: 'Pune',
    quote: 'Ordered a framed motivational print for my home office — thick matte stock and zero glare under warm lights.',
  },
  {
    name: 'Rohan Mehta',
    city: 'Bengaluru',
    quote: 'The walnut custom frame feels genuinely gallery-grade. Packaging kept the acrylic spotless during delivery.',
  },
  {
    name: 'Priya Nair',
    city: 'Kochi',
    quote: 'Picked up the minimalist postcard kit and limestone wallpaper swatch — elevated our living room instantly.',
  },
];

export function HomePage() {
  const {
    data: categories,
    loading: catLoading,
    error: catError,
    refetch: refetchCats,
  } = useFetch(() => categoryService.getAll(), []);

  const {
    data: productsResult,
    loading: prodLoading,
    error: prodError,
    refetch: refetchProds,
  } = useFetch(() => productService.getAll({ limit: 8, sort: 'newest' }), []);

  const allProducts = productsResult?.items || [];
  const bestSellers = allProducts.slice(0, 4);
  const newArrivals = allProducts.slice(4, 8).length > 0 ? allProducts.slice(4, 8) : allProducts.slice(0, 4);
  const customShowcaseProduct = allProducts.find(
    (p) => p.category?.slug === 'customized-photo-frames' && p.images?.length > 0
  );
  const customShowcaseImage =
    customShowcaseProduct?.images?.find((img) => img.isPrimary)?.imageUrl ||
    customShowcaseProduct?.images?.[0]?.imageUrl ||
    'https://images.unsplash.com/photo-1519710164239-da123dc03ef4?auto=format&fit=crop&w=700&q=80';

  return (
    <div>
      <HeroBanner />

      {/* Trust Bar */}
      <section className="border-b border-sand bg-surface">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 grid grid-cols-2 lg:grid-cols-4 gap-6">
          {[
            { icon: Award, title: '300 GSM Matte Prints', desc: 'Museum-grade archival inks' },
            { icon: Frame, title: 'Precision Framing', desc: 'Shatterproof acrylic front' },
            { icon: Truck, title: 'Pan-India Shipping', desc: 'Carefully packed in crates' },
            { icon: ShieldCheck, title: 'Original Brand Craft', desc: 'Made fresh for your space' },
          ].map(({ icon: Icon, title, desc }) => (
            <div key={title} className="flex items-start gap-3">
              <Icon className="w-5 h-5 text-gold shrink-0 mt-0.5" />
              <div>
                <p className="text-xs sm:text-sm font-semibold">{title}</p>
                <p className="text-xs text-muted">{desc}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Featured Categories */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
        <div className="flex items-end justify-between gap-4 mb-8">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-gold-dark mb-1">
              Five Signature Pillars
            </p>
            <h2 className="font-serif text-3xl sm:text-5xl font-medium">Featured Categories</h2>
          </div>
          <Link to="/categories" className="text-xs font-semibold uppercase tracking-wider underline underline-offset-4 hover:text-gold-dark">
            View All
          </Link>
        </div>

        {catLoading && <LoadingSpinner label="Loading categories..." />}
        {catError && <ErrorMessage message={catError} onRetry={refetchCats} />}
        {!catLoading && !catError && (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4 sm:gap-5">
            {(categories || []).map((cat) => (
              <CategoryCard key={cat.id} category={cat} />
            ))}
          </div>
        )}
      </section>

      {/* Best-Selling Products */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="flex items-end justify-between gap-4 mb-8">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-gold-dark mb-1">
              Most Loved
            </p>
            <h2 className="font-serif text-3xl sm:text-5xl font-medium">Best-Selling Pieces</h2>
          </div>
          <Link to="/shop" className="text-xs font-semibold uppercase tracking-wider underline underline-offset-4 hover:text-gold-dark">
            Shop All
          </Link>
        </div>

        {prodLoading && <LoadingSpinner label="Loading products..." />}
        {prodError && <ErrorMessage message={prodError} onRetry={refetchProds} />}
        {!prodLoading && !prodError && (
          <ProductGrid products={bestSellers} emptyMessage="Seed PostgreSQL to see products" />
        )}
      </section>

      {/* Customized Photo Frame Showcase */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 my-16">
        <div className="grid lg:grid-cols-2 bg-charcoal text-white overflow-hidden">
          <div className="p-8 sm:p-14 flex flex-col justify-center space-y-5">
            <span className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.2em] text-gold">
              <Sparkles className="w-4 h-4" /> Customized Photo Frame Showcase
            </span>
            <h2 className="font-serif text-4xl sm:text-5xl font-medium leading-[1.08]">
              Your Favourite Moments, Framed Like Fine Art.
            </h2>
            <p className="text-sm sm:text-base text-white/75 leading-relaxed">
              Our upcoming live customization studio builds on the PostgreSQL Customization model — enabling image uploads, frame size selection, portrait/landscape orientation, and personalized captions.
            </p>
            <div>
              <Link to="/shop?category=customized-photo-frames" className="btn-gold">
                Browse Custom Frames
              </Link>
            </div>
          </div>
          <div className="min-h-[320px] bg-graphite flex items-center justify-center p-10">
            <div className="bg-ivory p-4 shadow-2xl border-[12px] border-[#1D1C1A] max-w-xs w-full">
              <img
                src={customShowcaseImage}
                alt={customShowcaseProduct?.name || 'Minimalist framed showcase'}
                className="w-full aspect-[4/5] object-cover"
              />
              <p className="font-serif italic text-center text-charcoal mt-3">
                {customShowcaseProduct?.name || 'Framed for Keeps'} · Joydeal Studio
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Promotional Offer Banner */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 my-12">
        <PromotionalBanner
          eyebrow="Seasonal Gallery Offer"
          title="Upgrade Workspaces, Living Rooms & Events"
          description="Combine motivational frames, postcard kits, custom wallpapers, and event banners with direct GST invoicing and dependable pan-India dispatch."
          ctaText="Explore Shop"
          ctaTo="/shop"
        />
      </section>

      {/* New Arrivals */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="flex items-end justify-between gap-4 mb-8">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-gold-dark mb-1">
              Just Landed
            </p>
            <h2 className="font-serif text-3xl sm:text-5xl font-medium">New Arrivals</h2>
          </div>
        </div>
        {!prodLoading && !prodError && <ProductGrid products={newArrivals} />}
      </section>

      {/* Customer Testimonials */}
      <section className="border-y border-sand bg-surface py-16 mt-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-lg mx-auto mb-10">
            <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-gold-dark mb-1">
              Customer Words
            </p>
            <h2 className="font-serif text-3xl sm:text-5xl font-medium">Trusted Across Homes &amp; Studios</h2>
          </div>
          <div className="grid md:grid-cols-3 gap-6">
            {TESTIMONIALS.map((t) => (
              <article key={t.name} className="bg-ivory border border-sand p-6 space-y-4">
                <div className="flex gap-1 text-gold">
                  {[1, 2, 3, 4, 5].map((i) => (
                    <Star key={i} className="w-4 h-4 fill-gold" />
                  ))}
                </div>
                <p className="text-sm text-muted leading-relaxed">“{t.quote}”</p>
                <p className="text-xs font-semibold text-charcoal pt-2 border-t border-sand">
                  {t.name} <span className="text-muted font-normal">· {t.city}</span>
                </p>
              </article>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
