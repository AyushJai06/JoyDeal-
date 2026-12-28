import { Component } from 'react';
import { Home, RefreshCw } from 'lucide-react';

function isChunkLoadError(error) {
  const name = String(error?.name || '');
  const message = String(error?.message || '');
  return (
    name === 'ChunkLoadError' ||
    /Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module|Loading chunk [\d]+ failed/i.test(
      message
    )
  );
}

export class ChunkErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, isChunkError: false };
  }

  static getDerivedStateFromError(error) {
    return {
      hasError: true,
      isChunkError: isChunkLoadError(error),
    };
  }

  componentDidCatch(error, errorInfo) {
    if (import.meta.env.DEV) {
      console.error('[ChunkErrorBoundary]', error, errorInfo);
    }
  }

  handleRetry = () => {
    if (this.state.isChunkError) {
      if (typeof window !== 'undefined') {
        window.location.reload();
      }
      return;
    }
    this.setState({ hasError: false, isChunkError: false });
  };

  handleReload = () => {
    if (typeof window !== 'undefined') {
      window.location.reload();
    }
  };

  render() {
    if (this.state.hasError) {
      const { isChunkError } = this.state;

      return (
        <div className="max-w-lg mx-auto my-12 bg-surface border border-sand p-7 text-center space-y-4">
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-gold-dark">
            {isChunkError ? 'Update Notice' : 'Page Interrupted'}
          </p>
          <h2 className="font-serif text-2xl text-charcoal">
            {isChunkError ? 'Unable to load latest view' : 'Something went wrong'}
          </h2>
          <p className="text-xs text-muted leading-relaxed">
            {isChunkError
              ? 'A newer version of Joydeal may have been deployed or your connection dropped. Reload the page to fetch the latest assets.'
              : 'An unexpected issue interrupted this view. You can try loading this section again or return to the homepage.'}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
            <button
              type="button"
              onClick={this.handleRetry}
              className="btn-primary inline-flex items-center gap-2"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              {isChunkError ? 'Reload Page' : 'Try Again'}
            </button>
            <a
              href="/"
              className="btn-outline inline-flex items-center gap-2"
            >
              <Home className="w-3.5 h-3.5" />
              Go to Homepage
            </a>
            {!isChunkError && (
              <button
                type="button"
                onClick={this.handleReload}
                className="text-xs text-muted underline hover:text-charcoal px-2 py-1"
              >
                Reload Page
              </button>
            )}
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
