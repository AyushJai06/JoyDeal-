import { useState } from 'react';
import { ErrorMessage } from './ErrorMessage';

export function LoginForm({ onSubmit, busy = false, error = '' }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const handleSubmit = (e) => {
    e.preventDefault();
    onSubmit({ email, password });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <ErrorMessage message={error} />
      <div>
        <label className="field-label" htmlFor="login-email">
          Email Address
        </label>
        <input
          id="login-email"
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="you@example.com"
          className="input-field"
        />
      </div>
      <div>
        <label className="field-label" htmlFor="login-password">
          Password
        </label>
        <input
          id="login-password"
          type="password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="Enter your password"
          className="input-field"
        />
      </div>
      <button type="submit" disabled={busy} className="btn-primary w-full py-3.5">
        {busy ? 'Signing in...' : 'Sign In'}
      </button>
    </form>
  );
}
