import { Link } from 'react-router-dom';
import { ArrowRight, Sparkles } from 'lucide-react';

export function HeroBanner() {
  return (
    <section className="relative min-h-[540px] sm:min-h-[620px] bg-charcoal overflow-hidden flex items-end">
      <img
        src="https://images.unsplash.com/photo-1616486338812-3dadae4b4ace?auto=format&fit=crop&w=1800&q=85"
        alt="Minimalist framed wall gallery interior"
        className="absolute inset-0 w-full h-full object-cover opacity-65"
      />
      <div className="absolute inset-0 bg-gradient-to-t from-charcoal/90 via-charcoal/40 to-transparent" />

      <div className="relative max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 pb-14 sm:pb-20 pt-28">
        <div className="max-w-2xl space-y-5">
          <span className="inline-flex items-center gap-2 border border-white/25 bg-white/10 backdrop-blur px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.2em] text-white">
            <Sparkles className="w-3.5 h-3.5 text-gold" />
            Original Joydeal Studio Collection
          </span>
          <h1 className="font-serif text-4xl sm:text-6xl lg:text-7xl font-medium text-white leading-[1.03]">
            Curated Walls. Timeless Stories.
          </h1>
          <p className="text-sm sm:text-base text-white/80 max-w-xl leading-relaxed">
            Gallery-grade customized photo frames, motivational framed prints, collector postcards, bespoke wallpapers, and crisp event banners — crafted for Indian spaces.
          </p>
          <div className="flex flex-wrap gap-3 pt-2">
            <Link to="/shop" className="btn-gold">
              Explore Collection <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              to="/shop?category=customized-photo-frames"
              className="inline-flex items-center gap-2 border border-white/65 text-white px-6 py-3 text-xs font-semibold uppercase tracking-[0.14em] hover:bg-white hover:text-charcoal transition-colors"
            >
              Custom Photo Frames
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
