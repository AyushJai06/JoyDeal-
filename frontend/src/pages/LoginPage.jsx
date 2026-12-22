import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { LoginForm } from '../components/LoginForm';

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const redirectTo = location.state?.from;

  const handleLogin = async (credentials) => {
    setBusy(true);
    setError('');
    try {
      const user = await login(credentials);
      navigate(redirectTo || (user.role === 'ADMIN' ? '/admin' : '/account'));
    } catch (err) {
      setError(err.message || 'Login failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-md mx-auto px-4 py-16">
      <div className="bg-surface border border-sand p-8 space-y-6">
        <div className="text-center">
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-gold-dark">
            Joydeal Account
          </p>
          <h1 className="font-serif text-4xl font-medium mt-1">Sign In</h1>
        </div>

        <LoginForm onSubmit={handleLogin} busy={busy} error={error} />

        <p className="text-center text-xs text-muted pt-3 border-t border-sand">
          New to Joydeal.store?{' '}
          <Link to="/register" state={location.state} className="text-charcoal font-semibold underline">
            Create an account
          </Link>
        </p>
      </div>
    </div>
  );
}
