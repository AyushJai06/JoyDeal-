import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  ChevronDown,
  Heart,
  LayoutGrid,
  Menu,
  Shield,
  ShoppingBag,
  Sparkles,
  User,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { useCategories } from '../context/CategoryContext';
import { useWishlist } from '../context/WishlistContext';
import { MobileNav } from './MobileNav';
import { SearchBar } from './SearchBar';
import { optimizeCloudinaryUrl } from '../utils/cloudinaryImage';

const STATIC_NAV_LINKS = [
  { label: 'Shop All', to: '/shop' },
  { label: 'Categories', to: '/categories' },
  { label: 'About Studio', to: '/about' },
  { label: 'Contact', to: '/contact' },
];

const CURATED_HIGHLIGHTS = [
  { label: 'Motivational Artwork', to: '/shop?search=motivational' },
  { label: 'Personalized Gifts', to: '/shop?category=customized-photo-frames' },
  { label: 'Minimalist Wall Decor', to: '/shop?search=minimalist' },
  { label: 'Workspace Inspiration', to: '/shop?search=office' },
];

export function Navbar() {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, isAdmin } = useAuth();
  const { itemCount } = useCart();
  const { wishlistCount } = useWishlist();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [megaOpen, setMegaOpen] = useState(false);
  const megaContainerRef = useRef(null);

  const { categories } = useCategories();
  const activeCategories = Array.isArray(categories) ? categories : [];

  useEffect(() => {
    setMegaOpen(false);
    setMobileOpen(false);
  }, [location.pathname, location.search]);

  useEffect(() => {
    if (!megaOpen) return undefined;

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') setMegaOpen(false);
    };
    const handleClickOutside = (event) => {
      if (megaContainerRef.current && !megaContainerRef.current.contains(event.target)) {
        setMegaOpen(false);
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [megaOpen]);

  const firstName = user?.name ? String(user.name).trim().split(/\s+/)[0] : '';

  return (
    <>
      {/* Announcement Bar */}
      <div className="bg-[#000000] text-white text-[10px] sm:text-[11px] font-medium uppercase tracking-[0.14em] sm:tracking-[0.16em] py-2 px-4 text-center">
        <span className="inline-flex items-center justify-center gap-2">
          <Sparkles className="w-3.5 h-3.5 text-gold shrink-0" aria-hidden="true" />
          CRAFTED TO ORDER IN INDIA · ARCHIVAL 300 GSM PRINTS · FREE SHIPPING ON PREPAID ORDERS ABOVE ₹499
        </span>
      </div>

      {/* Main Sticky Header */}
      <header
        ref={megaContainerRef}
        className="sticky top-0 z-40 bg-ivory/95 backdrop-blur border-b border-sand"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 sm:h-[72px] flex items-center justify-between gap-3 sm:gap-5">
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <button
              type="button"
              className="lg:hidden p-1.5 text-charcoal hover:text-gold-dark transition-colors"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
            >
              <Menu className="w-6 h-6" />
            </button>

            <Link to="/" className="flex items-baseline gap-1 shrink-0">
              <span className="font-serif text-2xl sm:text-3xl font-semibold tracking-tight text-charcoal">
                Joydeal
              </span>
              <span className="text-[10px] font-semibold uppercase tracking-[0.2em] text-gold">
                .store
              </span>
            </Link>
          </div>

          {/* Prominent Desktop & Tablet Product Search */}
          <div className="hidden md:block flex-1 max-w-xl mx-2">
            <SearchBar
              compact
              onSearch={(q) => navigate(q ? `/shop?search=${encodeURIComponent(q)}` : '/shop')}
            />
          </div>

          {/* Right Utility Actions */}
          <div className="flex items-center gap-1 sm:gap-2.5 shrink-0">
            {isAdmin && (
              <Link
                to="/admin"
                className="hidden sm:inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider px-2.5 py-1.5 border border-gold/40 bg-gold-soft text-charcoal hover:bg-gold hover:text-white transition-colors"
              >
                <Shield className="w-3.5 h-3.5" /> Admin
              </Link>
            )}

            <Link
              to="/wishlist"
              className="relative inline-flex items-center gap-1.5 p-2 text-charcoal/85 hover:text-charcoal transition-colors"
              aria-label={`Wishlist (${wishlistCount})`}
              title="Wishlist"
            >
              <Heart className="w-5 h-5" />
              <span className="hidden xl:inline text-xs font-medium">Wishlist</span>
              {wishlistCount > 0 && (
                <span className="absolute -top-0.5 right-0 xl:static min-w-[18px] h-[18px] px-1 rounded-full bg-gold text-white text-[10px] font-semibold flex items-center justify-center tabular-nums">
                  {wishlistCount > 99 ? '99+' : wishlistCount}
                </span>
              )}
            </Link>

            <Link
              to={user ? '/account' : '/login'}
              className="inline-flex items-center gap-1.5 p-2 text-charcoal/85 hover:text-charcoal transition-colors"
              aria-label={user ? 'My Account' : 'Sign In'}
              title={user ? 'My Account' : 'Sign In'}
            >
              <User className="w-5 h-5" />
              <span className="hidden xl:inline text-xs font-medium max-w-[90px] truncate">
                {firstName || 'Sign In'}
              </span>
            </Link>

            <Link
              to="/cart"
              className="relative inline-flex items-center gap-1.5 p-2 text-charcoal/85 hover:text-charcoal transition-colors"
              aria-label={`Shopping Cart (${itemCount})`}
              title="Shopping Cart"
            >
              <ShoppingBag className="w-5 h-5" />
              <span className="hidden xl:inline text-xs font-medium">Cart</span>
              {itemCount > 0 && (
                <span className="absolute -top-0.5 right-0 xl:static min-w-[18px] h-[18px] px-1 rounded-full bg-charcoal text-white text-[10px] font-semibold flex items-center justify-center tabular-nums">
                  {itemCount > 99 ? '99+' : itemCount}
                </span>
              )}
            </Link>
          </div>
        </div>

        {/* Always-Visible Mobile Search Bar */}
        <div className="md:hidden border-t border-sand/70 bg-ivory px-4 py-2">
          <SearchBar
            compact
            placeholder="Search frames, art prints, wallpapers..."
            onSearch={(q) => navigate(q ? `/shop?search=${encodeURIComponent(q)}` : '/shop')}
          />
        </div>

        {/* Secondary Category & Mega-Menu Bar (Desktop) */}
        <div className="hidden lg:block border-t border-sand/70 bg-surface/90">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-11 flex items-center justify-between gap-6">
            <nav className="flex items-center gap-5 min-w-0" aria-label="Primary categories">
              <button
                type="button"
                onClick={() => setMegaOpen((prev) => !prev)}
                aria-expanded={megaOpen}
                aria-controls="joydeal-category-megamenu"
                className={`inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider px-2.5 py-1.5 border transition-colors shrink-0 ${
                  megaOpen
                    ? 'bg-charcoal text-white border-charcoal'
                    : 'bg-ivory border-sand text-charcoal hover:border-charcoal'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5 text-gold" aria-hidden="true" />
                Collections
                <ChevronDown
                  className={`w-3.5 h-3.5 transition-transform ${megaOpen ? 'rotate-180' : ''}`}
                  aria-hidden="true"
                />
              </button>

              <Link
                to="/shop"
                className="text-xs font-medium uppercase tracking-wider text-charcoal/85 hover:text-gold-dark transition-colors whitespace-nowrap"
              >
                Shop All
              </Link>

              {activeCategories.slice(0, 5).map((cat) => (
                <Link
                  key={cat.id}
                  to={`/shop?category=${cat.slug}`}
                  className="text-xs font-medium uppercase tracking-wider text-charcoal/80 hover:text-gold-dark transition-colors truncate max-w-[190px]"
                  title={cat.name}
                >
                  {cat.name}
                </Link>
              ))}
            </nav>

            <div className="flex items-center gap-4 shrink-0 text-[11px] font-medium uppercase tracking-wider text-muted">
              <Link to="/categories" className="hover:text-charcoal transition-colors">
                All Categories
              </Link>
              <Link to="/about" className="hover:text-charcoal transition-colors">
                About Studio
              </Link>
            </div>
          </div>
        </div>

        {/* Category Mega Menu Dropdown */}
        {megaOpen && (
          <div
            id="joydeal-category-megamenu"
            className="hidden lg:block absolute inset-x-0 top-full bg-surface border-b border-sand shadow-soft z-40"
          >
            <div className="max-w-7xl mx-auto px-6 lg:px-8 py-7 grid grid-cols-12 gap-8">
              <div className="col-span-8 space-y-4">
                <div className="flex items-center justify-between border-b border-sand pb-2">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-gold-dark">
                    Shop by Category
                  </p>
                  <Link
                    to="/categories"
                    onClick={() => setMegaOpen(false)}
                    className="text-xs font-medium text-charcoal hover:text-gold-dark inline-flex items-center gap-1"
                  >
                    View Directory <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>

                {activeCategories.length === 0 ? (
                  <p className="text-sm text-muted py-4">
                    Browse all active wall art, custom frames, and studio prints in our shop.
                  </p>
                ) : (
                  <div className="grid grid-cols-2 xl:grid-cols-3 gap-3.5">
                    {activeCategories.map((cat) => (
                      <Link
                        key={cat.id}
                        to={`/shop?category=${cat.slug}`}
                        onClick={() => setMegaOpen(false)}
                        className="group flex items-center gap-3 p-2.5 border border-sand/80 bg-ivory/60 hover:border-charcoal hover:bg-ivory transition-colors"
                      >
                        <div className="w-12 h-14 bg-sand/50 overflow-hidden shrink-0 flex items-center justify-center">
                          {cat.image ? (
                            <img
                              src={optimizeCloudinaryUrl(cat.image, {
                                width: 160,
                                height: 200,
                                crop: 'fill',
                                gravity: 'auto',
                              })}
                              alt={cat.name}
                              loading="lazy"
                              decoding="async"
                              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                            />
                          ) : (
                            <span className="font-serif text-lg text-muted">
                              {cat.name?.slice(0, 1) || 'J'}
                            </span>
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-charcoal group-hover:text-gold-dark truncate">
                            {cat.name}
                          </p>
                          <p className="text-[11px] text-muted mt-0.5">
                            {cat._count?.products ?? 0} piece(s)
                          </p>
                        </div>
                      </Link>
                    ))}
                  </div>
                )}
              </div>

              <div className="col-span-4 border-l border-sand pl-7 flex flex-col justify-between space-y-5">
                <div className="space-y-3">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-gold-dark">
                    Curated Highlights
                  </p>
                  <ul className="space-y-2">
                    {CURATED_HIGHLIGHTS.map((item) => (
                      <li key={item.label}>
                        <Link
                          to={item.to}
                          onClick={() => setMegaOpen(false)}
                          className="text-xs font-medium text-charcoal hover:text-gold-dark inline-flex items-center gap-1.5"
                        >
                          <ArrowRight className="w-3 h-3 text-gold" />
                          {item.label}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="border border-sand bg-ivory p-4 space-y-1.5 text-xs">
                  <p className="font-semibold text-charcoal">Delivery Charges</p>
                  <p className="text-muted">Prepaid: FREE above ₹499 (₹49 up to ₹499)</p>
                  <p className="text-muted">COD: FREE at ₹699+ (₹49 below ₹699)</p>
                </div>
              </div>
            </div>
          </div>
        )}
      </header>

      <MobileNav
        open={mobileOpen}
        onClose={() => setMobileOpen(false)}
        links={STATIC_NAV_LINKS}
        categories={activeCategories}
        user={user}
        itemCount={itemCount}
        wishlistCount={wishlistCount}
      />
    </>
  );
}
