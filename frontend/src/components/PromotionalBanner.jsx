import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';

export function PromotionalBanner({
  eyebrow = 'Studio Offer',
  title,
  description,
  ctaText = 'Shop Now',
  ctaTo = '/shop',
  dark = false,
}) {
  return (
    <div
      className={`p-8 sm:p-12 flex flex-col md:flex-row items-start md:items-center justify-between gap-6 border ${
        dark ? 'bg-charcoal text-white border-charcoal' : 'bg-gold-soft/70 text-charcoal border-gold/30'
      }`}
    >
      <div className="max-w-xl space-y-2">
        <p
          className={`text-[11px] font-semibold uppercase tracking-[0.2em] ${
            dark ? 'text-gold' : 'text-gold-dark'
          }`}
        >
          {eyebrow}
        </p>
        <h2 className="font-serif text-3xl sm:text-4xl font-medium leading-tight">{title}</h2>
        {description && (
          <p className={`text-sm leading-relaxed ${dark ? 'text-white/75' : 'text-muted'}`}>
            {description}
          </p>
        )}
      </div>
      <Link to={ctaTo} className={dark ? 'btn-gold shrink-0' : 'btn-primary shrink-0'}>
        {ctaText} <ArrowRight className="w-4 h-4" />
      </Link>
    </div>
  );
}
