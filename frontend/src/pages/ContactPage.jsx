import { Mail, MapPin, Phone } from 'lucide-react';

export function ContactPage() {
  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-16 grid md:grid-cols-2 gap-12">
      <div className="space-y-5">
        <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-gold-dark">
          Contact Us
        </p>
        <h1 className="font-serif text-4xl sm:text-5xl font-medium">Reach Our Studio</h1>
        <p className="text-sm text-muted leading-relaxed">
          For product specifications, customized frame sizing, wallpaper estimates, or bulk banner inquiries, connect with our team.
        </p>
        <div className="space-y-3 text-sm pt-2">
          <p className="flex items-center gap-3"><Mail className="w-4 h-4 text-gold" /> support@joydeal.store</p>
          <p className="flex items-center gap-3"><Phone className="w-4 h-4 text-gold" /> Mon – Sat, 10 AM – 7 PM IST</p>
          <p className="flex items-center gap-3"><MapPin className="w-4 h-4 text-gold" /> Pan-India Online Storefront · joydeal.store</p>
        </div>
      </div>

      <div className="bg-surface border border-sand p-7 space-y-4">
        <h2 className="font-serif text-2xl">Direct Inquiry Form</h2>
        <p className="text-xs text-muted">
          Note: Contact message submission endpoint is scheduled for a future phase (no mock success response is generated here). Please email <strong>support@joydeal.store</strong> directly for now.
        </p>
        <input disabled placeholder="Full Name" className="input-field opacity-60 cursor-not-allowed" />
        <input disabled placeholder="Email Address" className="input-field opacity-60 cursor-not-allowed" />
        <textarea disabled rows={4} placeholder="Your message..." className="input-field opacity-60 cursor-not-allowed" />
        <button disabled className="btn-primary w-full">Coming in Next Phase</button>
      </div>
    </div>
  );
}
