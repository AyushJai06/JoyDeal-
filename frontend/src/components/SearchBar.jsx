import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, X } from 'lucide-react';

export function SearchBar({
  initialValue = '',
  onSearch,
  placeholder = 'Search frames, prints, postcards, wallpapers, banners...',
  compact = false,
}) {
  const [value, setValue] = useState(initialValue);
  const navigate = useNavigate();

  useEffect(() => {
    setValue(initialValue);
  }, [initialValue]);

  const submitQuery = (raw) => {
    const q = raw.trim();
    if (onSearch) {
      onSearch(q);
    } else if (q) {
      navigate(`/shop?search=${encodeURIComponent(q)}`);
    } else {
      navigate('/shop');
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    submitQuery(value);
  };

  return (
    <form
      onSubmit={handleSubmit}
      role="search"
      className={`flex items-center border border-sand bg-surface focus-within:border-charcoal transition-colors ${
        compact ? 'h-10' : ''
      }`}
    >
      <Search className="w-4 h-4 text-muted ml-3 shrink-0" aria-hidden="true" />
      <input
        type="search"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder={placeholder}
        aria-label="Search products"
        className={`w-full px-2.5 bg-transparent text-charcoal placeholder:text-muted/70 focus:outline-none ${
          compact ? 'py-1.5 text-xs sm:text-sm' : 'py-2.5 text-sm'
        }`}
      />
      {value && (
        <button
          type="button"
          onClick={() => {
            setValue('');
            if (onSearch && initialValue) onSearch('');
          }}
          aria-label="Clear search"
          className="p-1.5 text-muted hover:text-charcoal transition-colors"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      )}
      <button
        type="submit"
        className={`px-3.5 sm:px-4 font-semibold uppercase tracking-wider text-charcoal hover:bg-ivory hover:text-gold-dark border-l border-sand transition-colors shrink-0 ${
          compact ? 'h-full text-[11px]' : 'py-2.5 text-xs'
        }`}
      >
        Search
      </button>
    </form>
  );
}
