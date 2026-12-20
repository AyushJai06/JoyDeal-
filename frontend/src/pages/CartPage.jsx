import { Link } from 'react-router-dom';
import { ShoppingBag, Wrench } from 'lucide-react';

export function CartPage() {
  return (
    <div className="max-w-3xl mx-auto px-4 py-16 text-center space-y-5">
      <ShoppingBag className="w-10 h-10 text-gold mx-auto" />
      <h1 className="font-serif text-4xl sm:text-5xl font-medium">Shopping Cart</h1>
      <div className="bg-surface border border-sand p-6 text-sm text-muted space-y-2 text-left">
        <p className="inline-flex items-center gap-2 font-semibold text-charcoal">
          <Wrench className="w-4 h-4 text-gold-dark" /> Backend Module Status: HTTP 501 Placeholder
        </p>
        <p>
          The PostgreSQL <code>Cart</code> and <code>CartItem</code> Prisma models and the protected{' '}
          <code>/api/cart</code> Express route group are scaffolded. Cart add/update/remove endpoints will be implemented in the next development phase.
        </p>
      </div>
      <div className="flex flex-wrap justify-center gap-3 pt-2">
        <Link to="/shop" className="btn-primary">Continue Browsing</Link>
        <Link to="/checkout" className="btn-outline">Checkout Status</Link>
      </div>
    </div>
  );
}
