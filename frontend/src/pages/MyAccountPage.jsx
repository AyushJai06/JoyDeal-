import { useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { LogOut, MapPin, Package, Pencil, Plus, Shield, Trash2, User } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useFetch } from '../hooks/useFetch';
import { userService } from '../services/userService';
import { LoadingSpinner } from '../components/LoadingSpinner';
import { ErrorMessage } from '../components/ErrorMessage';
import { AddressForm } from '../components/AddressForm';

const EMPTY_ADDR = {
  fullName: '',
  phone: '',
  addressLine: '',
  city: '',
  state: '',
  postalCode: '',
  country: 'India',
  isDefault: false,
};

export function MyAccountPage() {
  const { user, loading, isAdmin, logout } = useAuth();
  const {
    data: addresses,
    loading: addrLoading,
    error: addrErr,
    refetch: refetchAddresses,
  } = useFetch(() => (user ? userService.getAddresses() : Promise.resolve([])), [user?.id]);

  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [addrForm, setAddrForm] = useState(EMPTY_ADDR);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  if (loading) return <LoadingSpinner label="Loading account..." />;
  if (!user) return <Navigate to="/login" replace />;

  const startNew = () => {
    setErr('');
    setMsg('');
    setEditingId(null);
    setAddrForm({ ...EMPTY_ADDR, fullName: user.name || '', phone: user.phone || '' });
    setShowForm(true);
  };

  const startEdit = (addr) => {
    setErr('');
    setMsg('');
    setEditingId(addr.id);
    setAddrForm({
      fullName: addr.fullName,
      phone: addr.phone,
      addressLine: addr.addressLine,
      city: addr.city,
      state: addr.state,
      postalCode: addr.postalCode,
      country: addr.country || 'India',
      isDefault: Boolean(addr.isDefault),
    });
    setShowForm(true);
  };

  const handleSaveAddress = async (e) => {
    e.preventDefault();
    setSaving(true);
    setErr('');
    setMsg('');
    try {
      if (editingId) {
        await userService.updateAddress(editingId, addrForm);
        setMsg('Delivery address updated.');
      } else {
        await userService.createAddress(addrForm);
        setMsg('Delivery address saved.');
      }
      setShowForm(false);
      setEditingId(null);
      await refetchAddresses();
    } catch (e2) {
      setErr(e2.message || 'Unable to save address.');
    } finally {
      setSaving(false);
    }
  };

  const handleRemoveAddress = async (addr) => {
    if (!window.confirm(`Remove delivery address for ${addr.fullName}?`)) return;
    setErr('');
    setMsg('');
    try {
      const res = await userService.deleteAddress(addr.id);
      setMsg(res?.archived ? 'Address archived (linked to past orders).' : 'Address removed.');
      await refetchAddresses();
    } catch (e2) {
      setErr(e2.message || 'Unable to remove address.');
    }
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-14 space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-sand pb-6">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-gold-dark">
            My Account
          </p>
          <h1 className="font-serif text-4xl sm:text-5xl font-medium mt-1">{user.name}</h1>
          <p className="text-sm text-muted">{user.email}</p>
        </div>
        <button onClick={logout} className="btn-outline py-2 px-4">
          <LogOut className="w-4 h-4" /> Logout
        </button>
      </div>

      <div className="grid sm:grid-cols-2 gap-5">
        <div className="bg-surface border border-sand p-6 space-y-2">
          <User className="w-5 h-5 text-gold" />
          <h2 className="font-serif text-2xl">Profile Details</h2>
          <p className="text-xs text-muted">
            Role: <strong className="text-charcoal">{user.role}</strong>
          </p>
          <p className="text-xs text-muted">Phone: {user.phone || 'Not provided'}</p>
        </div>

        <Link
          to="/orders"
          className="bg-surface border border-sand p-6 space-y-2 hover:border-charcoal transition-colors block"
        >
          <Package className="w-5 h-5 text-gold" />
          <h2 className="font-serif text-2xl">My Orders</h2>
          <p className="text-xs text-muted">
            View order history, customization snapshots, and cancel pending orders.
          </p>
        </Link>

        {isAdmin && (
          <Link
            to="/admin"
            className="bg-charcoal text-white border border-charcoal p-6 space-y-2 sm:col-span-2 block"
          >
            <Shield className="w-5 h-5 text-gold" />
            <h2 className="font-serif text-2xl">Admin Dashboard</h2>
            <p className="text-xs text-white/70">
              Manage products, categories, Cloudinary images, and dashboard overview metrics.
            </p>
          </Link>
        )}
      </div>

      {/* Saved Delivery Addresses */}
      <section className="bg-surface border border-sand p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-sand pb-3">
          <h2 className="font-serif text-2xl flex items-center gap-2">
            <MapPin className="w-5 h-5 text-gold" /> Saved Delivery Addresses
          </h2>
          {!showForm && (
            <button type="button" onClick={startNew} className="btn-outline py-2 px-4 text-xs">
              <Plus className="w-3.5 h-3.5" /> Add Address
            </button>
          )}
        </div>

        {msg && (
          <div className="bg-green-50 border border-forest/30 text-forest px-4 py-2.5 text-xs font-medium">
            {msg}
          </div>
        )}
        {(err || addrErr) && <ErrorMessage message={err || addrErr} />}

        {showForm && (
          <form onSubmit={handleSaveAddress} className="border border-sand bg-ivory/40 p-4 space-y-4">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-charcoal">
              {editingId ? 'Edit Delivery Address' : 'New Delivery Address'}
            </h3>
            <AddressForm value={addrForm} onChange={setAddrForm} disabled={saving} />
            <div className="flex gap-3">
              <button type="submit" disabled={saving} className="btn-primary py-2.5">
                {saving ? 'Saving...' : editingId ? 'Save Changes' : 'Save Address'}
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => setShowForm(false)}
                className="btn-outline py-2.5"
              >
                Cancel
              </button>
            </div>
          </form>
        )}

        {addrLoading ? (
          <LoadingSpinner label="Loading saved addresses..." />
        ) : !addresses || addresses.length === 0 ? (
          <p className="text-xs text-muted">
            No saved delivery addresses yet. Add one here or during checkout.
          </p>
        ) : (
          <div className="grid sm:grid-cols-2 gap-4">
            {addresses.map((addr) => (
              <div key={addr.id} className="border border-sand p-4 text-xs space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-semibold text-charcoal">{addr.fullName}</p>
                  {addr.isDefault && (
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-gold-dark">
                      Default
                    </span>
                  )}
                </div>
                <p className="text-muted">{addr.phone}</p>
                <p className="text-muted">
                  {addr.addressLine}, {addr.city}, {addr.state} — {addr.postalCode}, {addr.country}
                </p>
                <div className="flex items-center gap-3 pt-2 border-t border-sand/60">
                  <button
                    type="button"
                    onClick={() => startEdit(addr)}
                    className="text-charcoal hover:underline inline-flex items-center gap-1"
                  >
                    <Pencil className="w-3 h-3" /> Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRemoveAddress(addr)}
                    className="text-crimson hover:underline inline-flex items-center gap-1"
                  >
                    <Trash2 className="w-3 h-3" /> Remove
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
