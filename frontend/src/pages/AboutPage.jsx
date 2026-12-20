import { Award, Frame, Layers, Sparkles } from 'lucide-react';

export function AboutPage() {
  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-16 space-y-12">
      <div className="max-w-3xl space-y-4">
        <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-gold-dark">
          About Joydeal.store
        </p>
        <h1 className="font-serif text-4xl sm:text-6xl font-medium leading-tight">
          Original Wall Art &amp; Framing Crafted for Modern Spaces.
        </h1>
        <p className="text-sm sm:text-base text-muted leading-relaxed">
          Joydeal.store is built to bring gallery-calibre customized photo frames, motivational framed prints, collector postcards, interior wallpapers, and sharp event banners together under one roof.
        </p>
      </div>

      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
        {[
          { icon: Frame, title: 'Heirloom Framing', text: 'Engineered wood mouldings with shatterproof clear acrylic fronts.' },
          { icon: Award, title: '300 GSM Matte Stock', text: 'Deep contrast with zero harsh glare under indoor lighting.' },
          { icon: Layers, title: 'Wallpapers & Banners', text: 'From serene textured room murals to 1440 DPI signage.' },
          { icon: Sparkles, title: 'Built to Personalize', text: 'Database and API foundation engineered for custom photo uploads.' },
        ].map(({ icon: Icon, title, text }) => (
          <div key={title} className="bg-surface border border-sand p-6 space-y-2.5">
            <Icon className="w-5 h-5 text-gold" />
            <h2 className="font-serif text-2xl">{title}</h2>
            <p className="text-xs text-muted leading-relaxed">{text}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
