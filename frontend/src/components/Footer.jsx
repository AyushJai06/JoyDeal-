import { Link } from 'react-router-dom';
import { ShieldCheck, Truck } from 'lucide-react';
import { useFetch } from '../hooks/useFetch';
import { categoryService } from '../services/categoryService';

export function Footer() {
  const { data: categories } = useFetch(() => categoryService.getAll(), []);
  const activeCategories = Array.isArray(categories) ? categories : [];

  return (
    <footer className="bg-charcoal text-white/80 mt-20">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-10">
        <div className="space-y-4">
          <Link to="/" className="inline-flex items-baseline gap-1">
            <span className="font-serif text-3xl font-semibold text-white">Joydeal</span>
            <span className="text-[11px] font-semibold uppercase tracking-[0.2em] text-gold">
              .store
            </span>
          </Link>
          <p className="text-sm text-white/65 leading-relaxed">
            Original gallery-grade customized photo frames, motivational wall art, postcards, wallpapers, and event banners crafted to order in India.
          </p>
          <div className="space-y-1.5 text-xs text-gold">
            <p className="inline-flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
              Archival 300 GSM · Pan-India Dispatch
            </p>
            <p className="inline-flex items-center gap-2 text-white/75">
              <Truck className="w-4 h-4 text-gold shrink-0" aria-hidden="true" />
              Prepaid FREE above ₹499 · COD FREE ₹699+
            </p>
          </div>
        </div>

        <div>
          <h4 className="font-sans text-xs font-semibold uppercase tracking-widest text-white mb-4">
            Shop by Category
          </h4>
          <ul className="space-y-2 text-sm text-white/65">
            {activeCategories.length > 0 ? (
              activeCategories.map((cat) => (
                <li key={cat.id}>
                  <Link
                    to={`/shop?category=${cat.slug}`}
                    className="hover:text-white transition-colors"
                  >
                    {cat.name}
                  </Link>
                </li>
              ))
            ) : (
              <>
                <li>
                  <Link to="/shop" className="hover:text-white transition-colors">
                    All Artwork &amp; Frames
                  </Link>
                </li>
                <li>
                  <Link to="/categories" className="hover:text-white transition-colors">
                    Browse Category Directory
                  </Link>
                </li>
              </>
            )}
          </ul>
        </div>

        <div>
          <h4 className="font-sans text-xs font-semibold uppercase tracking-widest text-white mb-4">
            Shopping &amp; Policies
          </h4>
          <ul className="space-y-2 text-sm text-white/65">
            <li><Link to="/shop" className="hover:text-white">Shop Catalog</Link></li>
            <li><Link to="/wishlist" className="hover:text-white">Wishlist</Link></li>
            <li><Link to="/cart" className="hover:text-white">Shopping Cart</Link></li>
            <li><Link to="/orders" className="hover:text-white">My Orders &amp; Cancellation</Link></li>
            <li><Link to="/#customer-trust" className="hover:text-white">Shipping &amp; Returns</Link></li>
            <li><Link to="/#faq" className="hover:text-white">FAQs</Link></li>
          </ul>
        </div>

        <div>
          <h4 className="font-sans text-xs font-semibold uppercase tracking-widest text-white mb-4">
            Studio &amp; Support
          </h4>
          <div className="space-y-2 text-sm text-white/65 leading-relaxed">
            <p>support@joydeal.store</p>
            <p>Mon – Sat, 10 AM – 7 PM IST</p>
            <p>Pan-India Online Storefront · joydeal.store</p>
          </div>
          <ul className="space-y-1.5 text-sm text-white/65 pt-4">
            <li><Link to="/about" className="hover:text-white">About Studio</Link></li>
            <li><Link to="/contact" className="hover:text-white">Contact Us</Link></li>
            <li><Link to="/account" className="hover:text-white">My Account</Link></li>
          </ul>
        </div>
      </div>

      <div className="border-t border-white/10 py-5 px-4 text-center text-xs text-white/45">
        © {new Date().getFullYear()} Joydeal.store · Original Brand Identity · Crafted in India
      </div>
    </footer>
  );
}
