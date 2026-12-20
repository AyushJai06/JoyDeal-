import { Link } from 'react-router-dom';
import { ShieldCheck } from 'lucide-react';

export function Footer() {
  return (
    <footer className="bg-charcoal text-white/80 mt-20">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-10">
        <div className="space-y-4">
          <Link to="/" className="inline-flex items-baseline gap-1">
            <span className="font-serif text-3xl font-semibold text-white">Joydeal</span>
            <span className="text-[11px] font-semibold uppercase tracking-[0.2em] text-gold">.store</span>
          </Link>
          <p className="text-sm text-white/60 leading-relaxed">
            Original gallery-grade customized photo frames, motivational wall art, postcards, wallpapers, and event banners crafted in India.
          </p>
          <p className="inline-flex items-center gap-2 text-xs text-gold">
            <ShieldCheck className="w-4 h-4" /> Archival 300 GSM · Pan-India Shipping
          </p>
        </div>

        <div>
          <h4 className="font-sans text-xs font-semibold uppercase tracking-widest text-white mb-4">
            Categories
          </h4>
          <ul className="space-y-2 text-sm text-white/65">
            <li><Link to="/shop?category=customized-photo-frames" className="hover:text-white">Customized Photo Frames</Link></li>
            <li><Link to="/shop?category=motivational-photo-frames" className="hover:text-white">Motivational Photo Frames</Link></li>
            <li><Link to="/shop?category=postcards" className="hover:text-white">Postcards</Link></li>
            <li><Link to="/shop?category=wallpapers" className="hover:text-white">Wallpapers</Link></li>
            <li><Link to="/shop?category=banners" className="hover:text-white">Banners</Link></li>
          </ul>
        </div>

        <div>
          <h4 className="font-sans text-xs font-semibold uppercase tracking-widest text-white mb-4">
            Company
          </h4>
          <ul className="space-y-2 text-sm text-white/65">
            <li><Link to="/about" className="hover:text-white">About Us</Link></li>
            <li><Link to="/contact" className="hover:text-white">Contact Us</Link></li>
            <li><Link to="/orders" className="hover:text-white">My Orders</Link></li>
            <li><Link to="/account" className="hover:text-white">My Account</Link></li>
          </ul>
        </div>

        <div>
          <h4 className="font-sans text-xs font-semibold uppercase tracking-widest text-white mb-4">
            Studio Contact
          </h4>
          <p className="text-sm text-white/65 leading-relaxed">
            support@joydeal.store
            <br />
            Mon – Sat, 10 AM – 7 PM IST
          </p>
          <div className="pt-4">
            <Link to="/admin" className="text-xs uppercase tracking-widest text-gold hover:underline">
              Admin Portal
            </Link>
          </div>
        </div>
      </div>

      <div className="border-t border-white/10 py-5 px-4 text-center text-xs text-white/45">
        © {new Date().getFullYear()} Joydeal.store · Original Brand Identity · All rights reserved
      </div>
    </footer>
  );
}
