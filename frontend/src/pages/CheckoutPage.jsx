import { Link } from 'react-router-dom';
import { Lock, Wrench } from 'lucide-react';

export function CheckoutPage() {
  return (
    <div className="max-w-3xl mx-auto px-4 py-16 text-center space-y-5">
      <Lock className="w-10 h-10 text-gold mx-auto" />
      <h1 className="font-serif text-4xl sm:text-5xl font-medium">Checkout</h1>
      <div className="bg-surface border border-sand p-6 text-sm text-muted space-y-2 text-left">
        <p className="inline-flex items-center gap-2 font-semibold text-charcoal">
          <Wrench className="w-4 h-4 text-gold-dark" /> Backend Module Status: HTTP 501 Placeholder
        </p>
        <p>
          The <code>Address</code>, <code>Order</code>, <code>OrderItem</code>, and <code>Payment</code> Prisma models are ready in PostgreSQL along with <code>/api/orders</code> and <code>/api/payments</code> placeholder routes. Payment gateway integration is intentionally not faked.
        </p>
      </div>
      <Link to="/shop" className="btn-primary">Return to Shop</Link>
    </div>
  );
}
