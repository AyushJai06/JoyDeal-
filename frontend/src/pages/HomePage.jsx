import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  ArrowRight,
  Award,
  ChevronDown,
  Frame,
  HelpCircle,
  Mail,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Star,
  Truck,
} from 'lucide-react';
import { useFetch } from '../hooks/useFetch';
import { useCategories } from '../context/CategoryContext';
import { productService } from '../services/productService';
import { formatINR } from '../services/api';
import { buildCloudinarySrcSet, optimizeCloudinaryUrl } from '../utils/cloudinaryImage';
import { HeroBanner } from '../components/HeroBanner';
import { CategoryCard } from '../components/CategoryCard';
import { ProductGrid } from '../components/ProductGrid';
import { ProductCard } from '../components/ProductCard';
import { LoadingSpinner } from '../components/LoadingSpinner';
import { ErrorMessage } from '../components/ErrorMessage';

const TESTIMONIALS = [
  {
    name: 'Ananya Verma',
    city: 'Pune',
    quote:
      'Ordered a framed motivational print for my home office — thick matte stock and zero glare under warm lights.',
  },
  {
    name: 'Rohan Mehta',
    city: 'Bengaluru',
    quote:
      'The walnut custom frame feels genuinely gallery-grade. Packaging kept the acrylic spotless during delivery.',
  },
  {
    name: 'Priya Nair',
    city: 'Kochi',
    quote:
      'Picked up the minimalist postcard kit and limestone wallpaper swatch — elevated our living room instantly.',
  },
];

const FAQS = [
  {
    q: 'What print paper and framing materials do you use?',
    a: 'Joydeal prints are produced on archival 300 GSM matte stock with engineered wood mouldings and shatterproof clear acrylic fronts to minimize indoor glare.',
  },
  {
    q: 'How are delivery charges calculated for Prepaid vs COD orders?',
    a: 'Prepaid orders cost ₹49 on subtotals of ₹499 or below and ship FREE above ₹499. Cash on Delivery (COD) orders cost ₹49 below ₹699 and ship FREE at ₹699 or above.',
  },
  {
    q: 'Which payment methods are currently active at checkout?',
    a: 'Cash on Delivery (COD) is currently active across India. Online Payment (UPI, cards, and netbanking) is scheduled for the next gateway rollout phase and is marked Coming Soon at checkout.',
  },
  {
    q: 'Can I upload my own photograph for Customized Photo Frames?',
    a: 'Yes. Eligible products under Customized Photo Frames support photo upload, frame size selection, portrait/landscape/square orientation, custom captions, and studio instructions on the product page.',
  },
  {
    q: 'What is the cancellation and return policy?',
    a: 'Orders still in PENDING status can be cancelled anytime from My Orders with automatic stock restoration. For post-delivery return or refund assistance, contact studio support at support@joydeal.store (Mon – Sat, 10 AM – 7 PM IST).',
  },
];

const CURATED_COLLECTION_CONFIG = [
  {
    key: 'motivational',
    eyebrow: 'Daily Focus',
    title: 'Motivational Artwork',
    description: 'Clean typographic and illustrated wall frames designed to anchor bedrooms, studies, and daily routines.',
    categorySlug: 'motivational-photo-frames',
    keywords: ['motivational', 'quote', 'peace', 'mindset', 'inspire', 'positive'],
    fallbackTo: '/shop?search=motivational',
  },
  {
    key: 'personalized',
    eyebrow: 'Heirloom Gifting',
    title: 'Personalized Gifts',
    description: 'Custom photo framing with orientation options, custom captions, and direct studio artwork notes.',
    categorySlug: 'customized-photo-frames',
    keywords: ['custom', 'personalized', 'gift', 'memory', 'portrait'],
    fallbackTo: '/shop?category=customized-photo-frames',
  },
  {
    key: 'minimalist',
    eyebrow: 'Quiet Aesthetics',
    title: 'Minimalist Wall Decor',
    description: 'Balanced compositions, calm palettes, and newspaper-style typography suited to modern interiors.',
    categorySlug: 'wallpapers',
    keywords: ['minimalist', 'aesthetic', 'modern', 'newspaper', 'decor'],
    fallbackTo: '/shop?search=minimalist',
  },
  {
    key: 'workspace',
    eyebrow: 'Studio & Desk',
    title: 'Workspace Inspiration',
    description: 'Low-glare matte framed art and clean visual statements built for home offices and study corners.',
    categorySlug: 'postcards',
    keywords: ['office', 'study', 'workspace', 'desk', 'calm'],
    fallbackTo: '/shop?search=office',
  },
];

function getProductDisplayPrice(product) {
  const regular = Number(product.price || 0);
  const sale = product.discountPrice ? Number(product.discountPrice) : null;
  return sale && sale < regular ? sale : regular;
}

function getPrimaryImageUrl(product) {
  const imgs = product?.images || [];
  return (imgs.find((img) => img.isPrimary) || imgs[0])?.imageUrl || null;
}

export function HomePage() {
  const location = useLocation();
  const [selectedCategorySlug, setSelectedCategorySlug] = useState('');
  const [openFaqIndex, setOpenFaqIndex] = useState(0);

  const {
    categories,
    loading: catLoading,
    error: catError,
    refreshCategories: refetchCats,
  } = useCategories();

  const {
    data: productsResult,
    loading: prodLoading,
    error: prodError,
    refetch: refetchProds,
  } = useFetch(
    ({ signal }) => productService.getAll({ limit: 12, sort: 'newest' }, { signal }),
    []
  );

  useEffect(() => {
    if (!location.hash) return;
    const id = location.hash.slice(1);
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [location.hash]);

  const activeCategories = Array.isArray(categories) ? categories : [];
  const allProducts = useMemo(() => productsResult?.items || [], [productsResult]);

  const featuredProducts = useMemo(() => {
    const filtered = selectedCategorySlug
      ? allProducts.filter((p) => p.category?.slug === selectedCategorySlug)
      : allProducts;
    return filtered.slice(0, 8);
  }, [allProducts, selectedCategorySlug]);

  const curatedCollections = useMemo(() => {
    const categoryBySlug = new Map(activeCategories.map((c) => [c.slug, c]));

    return CURATED_COLLECTION_CONFIG.map((cfg) => {
      const matchedCategory = categoryBySlug.get(cfg.categorySlug) || null;
      const matches = allProducts.filter((product) => {
        if (product.category?.slug === cfg.categorySlug) return true;
        const haystack = `${product.name || ''} ${product.description || ''} ${product.category?.name || ''}`.toLowerCase();
        return cfg.keywords.some((kw) => haystack.includes(kw));
      });

      const primaryProduct = matches[0] || null;
      const linkTo = matchedCategory
        ? `/shop?category=${matchedCategory.slug}`
        : primaryProduct
          ? `/products/${primaryProduct.slug}`
          : cfg.fallbackTo;

      return {
        ...cfg,
        matchedCategory,
        matchingProducts: matches.slice(0, 2),
        linkTo,
        previewImage: getPrimaryImageUrl(primaryProduct) || matchedCategory?.image || null,
      };
    });
  }, [activeCategories, allProducts]);

  const customCategory = activeCategories.find((c) => c.slug === 'customized-photo-frames');
  const storyShowcaseProduct =
    allProducts.find((p) => p.category?.slug === 'customized-photo-frames' && getPrimaryImageUrl(p)) ||
    allProducts.find((p) => Boolean(getPrimaryImageUrl(p))) ||
    null;
  const storyShowcaseImage =
    getPrimaryImageUrl(storyShowcaseProduct) ||
    customCategory?.image ||
    'https://images.unsplash.com/photo-1519710164239-da123dc03ef4?auto=format&fit=crop&w=800&q=80';

  return (
    <div>
      {/* 1. Editorial Hero & Display Panel Slideshow */}
      <HeroBanner />

      {/* 2. Studio & Delivery Assurance Strip */}
      <section className="border-b border-sand bg-surface" aria-label="Joydeal studio guarantees">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 grid grid-cols-2 lg:grid-cols-4 gap-5 sm:gap-6">
          {[
            {
              icon: Award,
              title: 'Archival 300 GSM Prints',
              desc: 'Low-glare matte stock for crisp detail',
            },
            {
              icon: Frame,
              title: 'Crafted to Order in India',
              desc: 'Engineered framing with clear acrylic fronts',
            },
            {
              icon: Truck,
              title: 'Free Prepaid Delivery > ₹499',
              desc: '₹49 at ₹499 or below · COD ₹699+ free',
            },
            {
              icon: ShieldCheck,
              title: 'Cash on Delivery Active',
              desc: '₹49 below ₹699 · Instant order tracking',
            },
          ].map(({ icon: Icon, title, desc }) => (
            <div key={title} className="flex items-start gap-3">
              <div className="w-9 h-9 bg-ivory border border-sand flex items-center justify-center shrink-0">
                <Icon className="w-4 h-4 text-gold-dark" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <p className="text-xs sm:text-sm font-semibold text-charcoal leading-snug">{title}</p>
                <p className="text-[11px] sm:text-xs text-muted mt-0.5 leading-snug">{desc}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 3. Shop by Category (Dynamic Backend Categories) */}
      <section
        id="shop-by-category"
        className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-16"
      >
        <div className="flex flex-wrap items-end justify-between gap-4 mb-8">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-gold-dark mb-1">
              Explore by Format
            </p>
            <h2 className="font-serif text-3xl sm:text-5xl font-medium text-charcoal">
              Shop by Category
            </h2>
          </div>
          <Link
            to="/categories"
            className="text-xs font-semibold uppercase tracking-wider text-charcoal underline underline-offset-4 hover:text-gold-dark inline-flex items-center gap-1"
          >
            View All Categories <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        {catLoading && <LoadingSpinner label="Loading categories..." />}
        {catError && <ErrorMessage message={catError} onRetry={refetchCats} />}
        {!catLoading && !catError && activeCategories.length === 0 && (
          <div className="border border-sand bg-surface p-8 text-center">
            <p className="text-sm text-muted">Active categories will appear here once published.</p>
          </div>
        )}
        {!catLoading && !catError && activeCategories.length > 0 && (
          <div
            className={`grid grid-cols-2 sm:grid-cols-3 gap-4 sm:gap-5 ${
              activeCategories.length >= 5 ? 'lg:grid-cols-5' : 'lg:grid-cols-3'
            }`}
          >
            {activeCategories.map((cat) => (
              <CategoryCard key={cat.id} category={cat} />
            ))}
          </div>
        )}
      </section>

      {/* 4. Featured Products with Filter & Shopping Actions */}
      <section
        id="featured-products"
        className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10"
      >
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-7 border-b border-sand pb-5">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-gold-dark mb-1">
              Studio Catalog
            </p>
            <h2 className="font-serif text-3xl sm:text-5xl font-medium text-charcoal">
              Featured Products
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setSelectedCategorySlug('')}
              className={`px-3.5 py-1.5 text-[11px] font-semibold uppercase tracking-wider border transition-colors ${
                selectedCategorySlug === ''
                  ? 'bg-charcoal text-white border-charcoal'
                  : 'bg-surface border-sand text-muted hover:border-charcoal hover:text-charcoal'
              }`}
            >
              All ({allProducts.length})
            </button>
            {activeCategories
              .filter((c) => allProducts.some((p) => p.category?.slug === c.slug))
              .map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedCategorySlug(cat.slug)}
                  className={`px-3.5 py-1.5 text-[11px] font-semibold uppercase tracking-wider border transition-colors ${
                    selectedCategorySlug === cat.slug
                      ? 'bg-charcoal text-white border-charcoal'
                      : 'bg-surface border-sand text-muted hover:border-charcoal hover:text-charcoal'
                  }`}
                >
                  {cat.name}
                </button>
              ))}
            <Link
              to="/shop"
              className="ml-1 text-xs font-semibold uppercase tracking-wider text-charcoal underline underline-offset-4 hover:text-gold-dark whitespace-nowrap"
            >
              View Full Catalog
            </Link>
          </div>
        </div>

        {prodLoading && <LoadingSpinner label="Loading featured artwork..." />}
        {prodError && <ErrorMessage message={prodError} onRetry={refetchProds} />}
        {!prodLoading && !prodError && (
          <ProductGrid
            products={featuredProducts}
            emptyMessage="No active products published yet"
          />
        )}
      </section>

      {/* 5. Curated Editorial Collections (Backed strictly by real catalog data) */}
      <section
        id="curated-collections"
        className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-16"
      >
        <div className="flex flex-wrap items-end justify-between gap-4 mb-8">
          <div className="max-w-xl">
            <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-gold-dark mb-1">
              Artlyft-Style Curation
            </p>
            <h2 className="font-serif text-3xl sm:text-5xl font-medium text-charcoal">
              Curated Collections
            </h2>
            <p className="text-sm text-muted mt-2 leading-relaxed">
              Browse wall themes curated directly from Joydeal’s active catalog across motivational prints, customizable frames, minimalist wall art, and office inspiration.
            </p>
          </div>
          <Link
            to="/shop"
            className="text-xs font-semibold uppercase tracking-wider text-charcoal underline underline-offset-4 hover:text-gold-dark inline-flex items-center gap-1"
          >
            Browse Full Catalog <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        <div className="grid md:grid-cols-2 gap-6">
          {curatedCollections.map((collection) => (
            <article
              key={collection.key}
              className="bg-surface border border-sand p-6 flex flex-col justify-between gap-5"
            >
              <div className="flex items-start justify-between gap-4 border-b border-sand/80 pb-4">
                <div className="space-y-1.5">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-gold-dark">
                    {collection.eyebrow}
                  </p>
                  <h3 className="font-serif text-2xl sm:text-3xl font-medium text-charcoal">
                    {collection.title}
                  </h3>
                  <p className="text-xs sm:text-sm text-muted leading-relaxed max-w-md">
                    {collection.description}
                  </p>
                </div>
                <Link
                  to={collection.linkTo}
                  className="shrink-0 text-[11px] font-semibold uppercase tracking-wider text-charcoal border border-sand px-3 py-1.5 hover:border-charcoal hover:bg-ivory transition-colors inline-flex items-center gap-1"
                >
                  Explore <ArrowRight className="w-3 h-3" />
                </Link>
              </div>

              {collection.matchingProducts.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {collection.matchingProducts.map((product) => {
                    const imgUrl = getPrimaryImageUrl(product);
                    return (
                      <Link
                        key={product.id}
                        to={`/products/${product.slug}`}
                        className="group flex items-center gap-3.5 p-2.5 border border-sand/75 bg-ivory/60 hover:border-charcoal transition-colors"
                      >
                        <div className="w-16 h-20 bg-sand/40 overflow-hidden shrink-0">
                          {imgUrl ? (
                            <img
                              src={optimizeCloudinaryUrl(imgUrl, {
                                width: 200,
                                height: 250,
                                crop: 'fill',
                                gravity: 'auto',
                              })}
                              srcSet={buildCloudinarySrcSet(imgUrl, [120, 200, 320], {
                                crop: 'fill',
                                gravity: 'auto',
                                aspectRatio: 1.25,
                              })}
                              sizes="64px"
                              width="64"
                              height="80"
                              alt={product.name}
                              loading="lazy"
                              decoding="async"
                              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                            />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center text-[10px] text-muted">
                              Joydeal
                            </div>
                          )}
                        </div>
                        <div className="min-w-0 space-y-1">
                          <p className="text-xs font-medium text-charcoal line-clamp-2 group-hover:text-gold-dark leading-snug">
                            {product.name}
                          </p>
                          <p className="text-xs font-semibold text-charcoal tabular-nums">
                            {formatINR(getProductDisplayPrice(product))}
                          </p>
                        </div>
                      </Link>
                    );
                  })}
                </div>
              ) : (
                <Link
                  to={collection.linkTo}
                  className="group flex items-center gap-4 p-3.5 border border-sand/80 bg-ivory/60 hover:border-charcoal transition-colors"
                >
                  <div className="w-16 h-20 bg-sand/40 overflow-hidden shrink-0 flex items-center justify-center">
                    {collection.previewImage ? (
                      <img
                        src={optimizeCloudinaryUrl(collection.previewImage, {
                          width: 200,
                          height: 250,
                          crop: 'fill',
                          gravity: 'auto',
                        })}
                        srcSet={buildCloudinarySrcSet(collection.previewImage, [120, 200, 320], {
                          crop: 'fill',
                          gravity: 'auto',
                          aspectRatio: 1.25,
                        })}
                        sizes="64px"
                        width="64"
                        height="80"
                        alt={collection.title}
                        loading="lazy"
                        decoding="async"
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                      />
                    ) : (
                      <Frame className="w-5 h-5 text-gold-dark" aria-hidden="true" />
                    )}
                  </div>
                  <div className="min-w-0 space-y-1">
                    <p className="text-xs font-semibold text-charcoal group-hover:text-gold-dark">
                      {collection.matchedCategory
                        ? `${collection.matchedCategory.name} Collection`
                        : `Explore ${collection.title}`}
                    </p>
                    <p className="text-xs text-muted leading-relaxed">
                      View available pieces and live catalog availability in our storefront.
                    </p>
                  </div>
                </Link>
              )}
            </article>
          ))}
        </div>
      </section>

      {/* 6. Brand Storytelling & Studio Craft */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 my-6">
        <div className="grid lg:grid-cols-12 bg-charcoal text-white overflow-hidden border border-charcoal">
          <div className="lg:col-span-7 p-8 sm:p-12 lg:p-14 flex flex-col justify-center space-y-6">
            <span className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.2em] text-gold">
              <Sparkles className="w-4 h-4" aria-hidden="true" /> Joydeal Studio Standard
            </span>
            <h2 className="font-serif text-3xl sm:text-5xl font-medium leading-[1.08]">
              Archival 300 GSM Prints, Crafted to Order in India.
            </h2>
            <p className="text-sm sm:text-base text-white/75 leading-relaxed max-w-2xl">
              Every frame and print is finished carefully — matte 300 GSM paper for rich contrast without indoor glare, protective acrylic glazing, and personalized framing options built for your photographs, quotes, wallpapers, and event signage.
            </p>

            <div className="grid sm:grid-cols-2 gap-4 pt-1 border-t border-white/15 text-xs">
              <div className="space-y-1 pt-2">
                <p className="font-semibold uppercase tracking-wider text-gold">
                  Personalized Artwork
                </p>
                <p className="text-white/70 leading-relaxed">
                  Upload photos, specify frame dimensions and orientation, and include custom captions on eligible frames.
                </p>
              </div>
              <div className="space-y-1 pt-2">
                <p className="font-semibold uppercase tracking-wider text-gold">
                  Transparent Delivery Charges
                </p>
                <p className="text-white/70 leading-relaxed">
                  Free prepaid delivery above ₹499 (₹49 up to ₹499). COD delivery ₹49 below ₹699 and FREE at ₹699 or above.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-3 pt-1">
              <Link to="/shop" className="btn-gold">
                Shop Collection <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                to="/about"
                className="inline-flex items-center gap-2 border border-white/40 text-white px-6 py-3 text-xs font-semibold uppercase tracking-[0.14em] hover:bg-white hover:text-charcoal transition-colors"
              >
                About Our Studio
              </Link>
            </div>
          </div>

          <div className="lg:col-span-5 min-h-[340px] bg-graphite flex items-center justify-center p-8 sm:p-12">
            <div className="bg-ivory p-4 shadow-frame border-[12px] border-[#1D1C1A] max-w-xs w-full">
              <img
                src={optimizeCloudinaryUrl(storyShowcaseImage, { width: 640, crop: 'limit' })}
                srcSet={buildCloudinarySrcSet(storyShowcaseImage, [320, 480, 640], {
                  crop: 'limit',
                })}
                sizes="(min-width: 1024px) 288px, 80vw"
                width="640"
                height="800"
                alt={storyShowcaseProduct?.name || 'Joydeal studio framed print showcase'}
                loading="lazy"
                decoding="async"
                className="w-full aspect-[4/5] object-cover"
              />
              <p className="font-serif italic text-center text-charcoal mt-3 text-sm line-clamp-1">
                {storyShowcaseProduct?.name || 'Archival 300 GSM · Crafted in India'}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 7. Customer Words, Delivery & Return Policies, and FAQs */}
      <section
        id="customer-trust"
        className="border-t border-sand bg-surface py-16 mt-14 space-y-14"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
          <div className="text-center max-w-xl mx-auto space-y-2">
            <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-gold-dark">
              Customer Words
            </p>
            <h2 className="font-serif text-3xl sm:text-5xl font-medium text-charcoal">
              Trusted Across Homes &amp; Studios
            </h2>
          </div>

          <div className="grid md:grid-cols-3 gap-6">
            {TESTIMONIALS.map((t) => (
              <article key={t.name} className="bg-ivory border border-sand p-6 space-y-4">
                <div className="flex gap-1 text-gold" aria-label="5 out of 5 stars">
                  {[1, 2, 3, 4, 5].map((i) => (
                    <Star key={i} className="w-4 h-4 fill-gold" aria-hidden="true" />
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

        {/* Policies & FAQs */}
        <div
          id="faq"
          className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 border-t border-sand grid lg:grid-cols-12 gap-10"
        >
          <div className="lg:col-span-5 space-y-5">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-gold-dark mb-1">
                Delivery, Returns &amp; Support
              </p>
              <h2 className="font-serif text-3xl sm:text-4xl font-medium text-charcoal">
                Clear Store Policies
              </h2>
            </div>

            <div className="space-y-3">
              <div className="bg-ivory border border-sand p-4 flex items-start gap-3">
                <Truck className="w-4 h-4 text-gold-dark shrink-0 mt-0.5" aria-hidden="true" />
                <div className="text-xs space-y-1">
                  <p className="font-semibold text-charcoal">Shipping &amp; Delivery Policy</p>
                  <p className="text-muted leading-relaxed">
                    Prepaid orders: ₹49 for ₹499 or below, <strong>FREE above ₹499</strong>. COD orders: ₹49 below ₹699, <strong>FREE at ₹699 or above</strong>.
                  </p>
                </div>
              </div>

              <div className="bg-ivory border border-sand p-4 flex items-start gap-3">
                <RotateCcw className="w-4 h-4 text-gold-dark shrink-0 mt-0.5" aria-hidden="true" />
                <div className="text-xs space-y-1">
                  <p className="font-semibold text-charcoal">Cancellation &amp; Return Policy</p>
                  <p className="text-muted leading-relaxed">
                    Unshipped <strong>PENDING</strong> orders can be cancelled in{' '}
                    <Link to="/orders" className="underline text-charcoal hover:text-gold-dark">
                      My Orders
                    </Link>
                    . For post-delivery return or refund requests, contact Studio Support.
                  </p>
                </div>
              </div>

              <div className="bg-ivory border border-sand p-4 flex items-start gap-3">
                <Mail className="w-4 h-4 text-gold-dark shrink-0 mt-0.5" aria-hidden="true" />
                <div className="text-xs space-y-1">
                  <p className="font-semibold text-charcoal">Studio Support</p>
                  <p className="text-muted leading-relaxed">
                    Email <strong>support@joydeal.store</strong> · Mon – Sat, 10 AM – 7 PM IST ·{' '}
                    <Link to="/contact" className="underline text-charcoal hover:text-gold-dark">
                      Contact Page
                    </Link>
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="lg:col-span-7 space-y-4">
            <div className="flex items-center gap-2">
              <HelpCircle className="w-4 h-4 text-gold-dark" aria-hidden="true" />
              <h3 className="font-serif text-2xl sm:text-3xl font-medium text-charcoal">
                Frequently Asked Questions
              </h3>
            </div>

            <div className="divide-y divide-sand border border-sand bg-ivory">
              {FAQS.map((item, idx) => {
                const isOpen = openFaqIndex === idx;
                return (
                  <div key={item.q}>
                    <button
                      type="button"
                      onClick={() => setOpenFaqIndex(isOpen ? -1 : idx)}
                      aria-expanded={isOpen}
                      className="w-full px-5 py-4 text-left flex items-center justify-between gap-4 hover:bg-surface transition-colors"
                    >
                      <span className="text-xs sm:text-sm font-semibold text-charcoal">
                        {item.q}
                      </span>
                      <ChevronDown
                        className={`w-4 h-4 text-muted shrink-0 transition-transform ${
                          isOpen ? 'rotate-180 text-charcoal' : ''
                        }`}
                        aria-hidden="true"
                      />
                    </button>
                    {isOpen && (
                      <div className="px-5 pb-4 text-xs sm:text-sm text-muted leading-relaxed bg-surface/60">
                        {item.a}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
