import { Link } from 'react-router-dom';
import { ArrowRight, Heart, ShoppingBag, User, X } from 'lucide-react';
import { SearchBar } from './SearchBar';

export function MobileNav({
  open,
  onClose,
  links = [],
  categories = [],
  user,
  itemCount = 0,
  wishlistCount = 0,
}) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 lg:hidden flex">
      <div className="fixed inset-0 bg-charcoal/50" onClick={onClose} aria-hidden="true" />
      <aside
        className="relative z-10 w-80 max-w-[88vw] bg-surface h-full flex flex-col p-6 shadow-2xl overflow-y-auto"
        aria-label="Mobile navigation"
      >
        <div className="flex items-center justify-between pb-4 border-b border-sand">
          <Link to="/" onClick={onClose} className="flex items-baseline gap-1">
            <span className="font-serif text-2xl font-semibold text-charcoal">Joydeal</span>
            <span className="text-[10px] font-semibold uppercase tracking-[0.2em] text-gold">
              .store
            </span>
          </Link>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close navigation"
            className="p-1.5 text-charcoal hover:text-gold-dark"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="pt-4 pb-3 border-b border-sand">
          <SearchBar compact onSearch={() => onClose()} />
        </div>

        <nav className="py-5 flex flex-col gap-3 flex-1">
          <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-gold-dark">
            Browse Store
          </p>
          {links.map((link) => (
            <Link
              key={link.to}
              to={link.to}
              onClick={onClose}
              className="text-sm font-medium uppercase tracking-wider text-charcoal hover:text-gold-dark flex items-center justify-between py-1"
            >
              <span>{link.label}</span>
              <ArrowRight className="w-3.5 h-3.5 text-muted" />
            </Link>
          ))}

          {categories.length > 0 && (
            <div className="border-t border-sand pt-4 mt-1 space-y-2.5">
              <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-gold-dark">
                Shop by Category
              </p>
              {categories.map((cat) => (
                <Link
                  key={cat.id}
                  to={`/shop?category=${cat.slug}`}
                  onClick={onClose}
                  className="flex items-center justify-between text-sm text-charcoal hover:text-gold-dark py-0.5"
                >
                  <span>{cat.name}</span>
                  {cat._count?.products !== undefined && (
                    <span className="text-[11px] text-muted tabular-nums">
                      {cat._count.products}
                    </span>
                  )}
                </Link>
              ))}
            </div>
          )}

          <div className="border-t border-sand pt-4 mt-2 flex flex-col gap-3">
            <Link
              to="/wishlist"
              onClick={onClose}
              className="text-sm text-charcoal font-medium flex items-center justify-between"
            >
              <span className="inline-flex items-center gap-2">
                <Heart className="w-4 h-4 text-gold" /> Wishlist
              </span>
              {wishlistCount > 0 && (
                <span className="text-xs font-semibold tabular-nums">{wishlistCount}</span>
              )}
            </Link>
            <Link
              to="/cart"
              onClick={onClose}
              className="text-sm text-charcoal font-medium flex items-center justify-between"
            >
              <span className="inline-flex items-center gap-2">
                <ShoppingBag className="w-4 h-4 text-gold" /> Shopping Cart
              </span>
              {itemCount > 0 && (
                <span className="text-xs font-semibold tabular-nums">{itemCount}</span>
              )}
            </Link>
            <Link
              to={user ? '/account' : '/login'}
              onClick={onClose}
              className="text-sm text-charcoal font-medium inline-flex items-center gap-2"
            >
              <User className="w-4 h-4 text-gold" />
              {user ? 'My Account & Orders' : 'Login / Register'}
            </Link>
            <Link to="/about" onClick={onClose} className="text-sm text-muted">
              About Studio
            </Link>
            <Link to="/contact" onClick={onClose} className="text-sm text-muted">
              Contact &amp; Support
            </Link>
            {user?.role === 'ADMIN' && (
              <Link
                to="/admin"
                onClick={onClose}
                className="text-sm font-semibold text-gold-dark pt-1"
              >
                Admin Dashboard
              </Link>
            )}
          </div>
        </nav>
      </aside>
    </div>
  );
}
