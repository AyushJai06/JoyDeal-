import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search } from 'lucide-react';

export function SearchBar({ initialValue = '', onSearch, placeholder = 'Search frames, postcards, wallpapers, banners...' }) {
  const [value, setValue] = useState(initialValue);
  const navigate = useNavigate();

  const handleSubmit = (e) => {
    e.preventDefault();
    const q = value.trim();
    if (onSearch) {
      onSearch(q);
    } else if (q) {
      navigate(`/shop?search=${encodeURIComponent(q)}`);
    } else {
      navigate('/shop');
    }
  };

  return (
    <form onSubmit={handleSubmit} className="flex items-center border border-sand bg-surface focus-within:border-charcoal transition-colors">
      <Search className="w-4 h-4 text-muted ml-3.5 shrink-0" />
      <input
        type="search"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder={placeholder}
        className="w-full px-3 py-2.5 text-sm bg-transparent focus:outline-none placeholder:text-muted/70"
      />
      <button
        type="submit"
        className="px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-charcoal hover:text-gold-dark border-l border-sand"
      >
        Search
      </button>
    </form>
  );
}
