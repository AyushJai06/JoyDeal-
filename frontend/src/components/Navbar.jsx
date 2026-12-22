import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Menu, ShoppingBag, User, Search, X, Shield, Sparkles } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { MobileNav } from './MobileNav';
import { SearchBar } from './SearchBar';

const NAV_LINKS = [
  { label: 'Shop', to: '/shop' },
  { label: 'Categories', to: '/categories' },
  { label: 'Custom Frames', to: '/shop?category=customized-photo-frames' },
  { label: 'Motivational', to: '/shop?category=motivational-photo-frames' },
  { label: 'Postcards', to: '/shop?category=postcards' },
  { label: 'Wallpapers', to: '/shop?category=wallpapers' },
  { label: 'Banners', to: '/shop?category=banners' },
];

export function Navbar() {
  const navigate = useNavigate();
  const { user, isAdmin } = useAuth();
  const { itemCount } = useCart();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);

  return (
    <>
      {/* Announcement Bar */}
      <div className="bg-charcoal text-white text-[11px] font-medium uppercase tracking-[0.16em] py-2 px-4 text-center">
        <span className="inline-flex items-center gap-2">
          <Sparkles className="w-3.5 h-3.5 text-gold shrink-0" />
          Crafted to order in India · Archival 300 GSM prints · Free shipping on prepaid orders above ₹699
        </span>
      </div>

      {/* Main Navigation */}
      <header className="sticky top-0 z-40 bg-ivory/95 backdrop-blur border-b border-sand">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 sm:h-[72px] flex items-center justify-between gap-4">
          <button
            type="button"
            className="lg:hidden p-1.5 text-charcoal"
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

          <nav className="hidden lg:flex items-center gap-5">
            {NAV_LINKS.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                className="text-xs font-medium uppercase tracking-wider text-charcoal/80 hover:text-charcoal transition-colors whitespace-nowrap"
              >
                {item.label}
              </Link>
            ))}
          </nav>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setSearchOpen((o) => !o)}
              className="p-2 text-charcoal/80 hover:text-charcoal"
              aria-label="Toggle search"
            >
              {searchOpen ? <X className="w-5 h-5" /> : <Search className="w-5 h-5" />}
            </button>
            {isAdmin && (
              <Link
                to="/admin"
                className="hidden sm:inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider px-2.5 py-1.5 border border-gold/40 bg-gold-soft text-charcoal hover:bg-gold hover:text-white transition-colors"
              >
                <Shield className="w-3.5 h-3.5" /> Admin
              </Link>
            )}
            <Link
              to={user ? '/account' : '/login'}
              className="p-2 text-charcoal/80 hover:text-charcoal"
              aria-label="Account"
            >
              <User className="w-5 h-5" />
            </Link>
            <Link to="/cart" className="relative p-2 text-charcoal/80 hover:text-charcoal" aria-label="Cart">
              <ShoppingBag className="w-5 h-5" />
              {itemCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-charcoal text-white text-[10px] font-semibold flex items-center justify-center tabular-nums">
                  {itemCount > 99 ? '99+' : itemCount}
                </span>
              )}
            </Link>
          </div>
        </div>

        {searchOpen && (
          <div className="border-t border-sand bg-surface px-4 py-3">
            <div className="max-w-2xl mx-auto">
              <SearchBar
                onSearch={(q) => {
                  setSearchOpen(false);
                  navigate(q ? `/shop?search=${encodeURIComponent(q)}` : '/shop');
                }}
              />
            </div>
          </div>
        )}
      </header>

      <MobileNav open={mobileOpen} onClose={() => setMobileOpen(false)} links={NAV_LINKS} user={user} />
    </>
  );
}
