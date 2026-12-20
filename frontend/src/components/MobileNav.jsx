import { Link } from 'react-router-dom';
import { X } from 'lucide-react';

export function MobileNav({ open, onClose, links, user }) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 lg:hidden flex">
      <div className="fixed inset-0 bg-charcoal/45" onClick={onClose} />
      <aside className="relative z-10 w-80 max-w-[85vw] bg-surface h-full flex flex-col p-6 shadow-2xl">
        <div className="flex items-center justify-between pb-4 border-b border-sand">
          <span className="font-serif text-2xl font-semibold">
            Joydeal<span className="text-gold">.</span>
          </span>
          <button type="button" onClick={onClose} aria-label="Close navigation">
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="py-6 flex flex-col gap-4 flex-1">
          {links.map((link) => (
            <Link
              key={link.to}
              to={link.to}
              onClick={onClose}
              className="text-sm font-medium uppercase tracking-wider text-charcoal hover:text-gold-dark"
            >
              {link.label}
            </Link>
          ))}
          <div className="border-t border-sand pt-4 mt-2 flex flex-col gap-3">
            <Link to="/about" onClick={onClose} className="text-sm text-muted">About Us</Link>
            <Link to="/contact" onClick={onClose} className="text-sm text-muted">Contact Us</Link>
            <Link to={user ? '/account' : '/login'} onClick={onClose} className="text-sm text-charcoal font-medium">
              {user ? 'My Account' : 'Login / Register'}
            </Link>
            {user?.role === 'ADMIN' && (
              <Link to="/admin" onClick={onClose} className="text-sm font-semibold text-gold-dark">
                Admin Dashboard
              </Link>
            )}
          </div>
        </nav>
      </aside>
    </div>
  );
}
