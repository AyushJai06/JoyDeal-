import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ChevronLeft, ChevronRight, Sparkles } from 'lucide-react';
import { displayPanelService } from '../services/displayPanelService';
import { buildCloudinarySrcSet, optimizeCloudinaryUrl } from '../utils/cloudinaryImage';
import { resolveRenderedHeroIndices } from '../utils/heroSlideLoader';

const unsplashImage = (photoId, width) =>
  `https://images.unsplash.com/${photoId}?auto=format&fit=crop&w=${width}&q=80`;

const FALLBACK_TITLE = 'Make Your Walls Tell Your Story.';
const FALLBACK_DESCRIPTION =
  'Personalized photo frames, archival 300 GSM motivational prints, collector postcards, bespoke wallpapers, and crisp event banners — crafted to order in India.';

const slidePhotos = [
  {
    photoId: 'photo-1616486338812-3dadae4b4ace',
    description: 'A minimalist framed wall gallery in a modern living room',
  },
  {
    photoId: 'photo-1796152478678-3bd62f3843fc',
    description: 'A contemporary living room with minimalist furniture and wall art',
  },
  {
    photoId: 'photo-1550243595-4cb7dd708a89',
    description: 'A gallery wall of framed art above a living room sofa',
  },
  {
    photoId: 'photo-1762341124565-39c7d60fb38a',
    description: 'Framed motivational artwork displayed on a shelf',
  },
];

const FALLBACK_SLIDES = slidePhotos.map((slide) => ({
  ...slide,
  id: slide.photoId,
  src: unsplashImage(slide.photoId, 1800),
  srcSet: [640, 960, 1280, 1800]
    .map((width) => `${unsplashImage(slide.photoId, width)} ${width}w`)
    .join(', '),
  title: FALLBACK_TITLE,
  description: FALLBACK_DESCRIPTION,
  isFallback: true,
}));

const getReducedMotionPreference = () =>
  typeof window !== 'undefined' &&
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export function HeroBanner() {
  const [activeSlide, setActiveSlide] = useState(0);
  const [slides, setSlides] = useState(FALLBACK_SLIDES);
  const [isSlidesLoaded, setIsSlidesLoaded] = useState(false);
  const [readySlideKeys, setReadySlideKeys] = useState(() => new Set());
  const [loadedIndices, setLoadedIndices] = useState(() => new Set([0]));
  const [isPaused, setIsPaused] = useState(false);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(getReducedMotionPreference);
  const touchStart = useRef(null);

  useEffect(() => {
    let isMounted = true;
    displayPanelService
      .getActiveSlides()
      .then((result) => {
        if (!isMounted) return;
        const activeSlides = Array.isArray(result)
          ? result.filter((item) => item?.imageUrl).map((item) => ({ ...item, isFallback: false }))
          : [];
        setSlides(activeSlides.length > 0 ? activeSlides : FALLBACK_SLIDES);
        setActiveSlide(0);
        setIsSlidesLoaded(true);
      })
      .catch(() => {
        if (!isMounted) return;
        setSlides(FALLBACK_SLIDES);
        setActiveSlide(0);
        setIsSlidesLoaded(true);
      });

    return () => {
      isMounted = false;
    };
  }, []);

  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return undefined;

    const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    const updatePreference = () => setPrefersReducedMotion(mediaQuery.matches);
    updatePreference();

    if (typeof mediaQuery.addEventListener === 'function') {
      mediaQuery.addEventListener('change', updatePreference);
      return () => mediaQuery.removeEventListener('change', updatePreference);
    }

    mediaQuery.addListener(updatePreference);
    return () => mediaQuery.removeListener(updatePreference);
  }, []);

  const slideSequence = slides
    .map((item) => item.id || item.photoId || item.imageUrl)
    .join('|');
  const activeSlideObj = slides[activeSlide] || FALLBACK_SLIDES[0];
  const activeSlideKey = activeSlideObj?.id || activeSlideObj?.photoId || activeSlideObj?.imageUrl || String(activeSlide);
  const activeSlideReady = readySlideKeys.has(activeSlideKey);

  const prevSequenceRef = useRef(slideSequence);
  useEffect(() => {
    const sequenceChanged = prevSequenceRef.current !== slideSequence;
    prevSequenceRef.current = slideSequence;

    setLoadedIndices((prev) => {
      const base = sequenceChanged ? new Set([0]) : prev;
      const nextSet = resolveRenderedHeroIndices({
        slideCount: slides.length,
        activeSlide,
        isSlidesLoaded,
        activeSlideReady,
        previouslyLoadedIndices: base,
      });
      if (!sequenceChanged && nextSet.size === prev.size && [...nextSet].every((idx) => prev.has(idx))) {
        return prev;
      }
      return nextSet;
    });
  }, [slides.length, activeSlide, isSlidesLoaded, activeSlideReady, slideSequence]);

  const markSlideReady = (key) => {
    if (!key) return;
    setReadySlideKeys((prev) => {
      if (prev.has(key)) return prev;
      const next = new Set(prev);
      next.add(key);
      return next;
    });
  };

  useEffect(() => {
    if (!isSlidesLoaded || slides.length <= 1 || isPaused || prefersReducedMotion) {
      return undefined;
    }

    const timerId = window.setTimeout(() => {
      setActiveSlide((current) => (current + 1) % slides.length);
    }, 5000);

    return () => window.clearTimeout(timerId);
  }, [activeSlide, isSlidesLoaded, isPaused, prefersReducedMotion, slideSequence, slides.length]);

  const showPreviousSlide = () => {
    if (slides.length <= 1) return;
    setActiveSlide((current) => (current - 1 + slides.length) % slides.length);
  };

  const showNextSlide = () => {
    if (slides.length <= 1) return;
    setActiveSlide((current) => (current + 1) % slides.length);
  };

  const handleTouchStart = (event) => {
    const touch = event.changedTouches[0];
    touchStart.current = { x: touch.clientX, y: touch.clientY };
  };

  const handleTouchEnd = (event) => {
    if (!touchStart.current) return;

    const touch = event.changedTouches[0];
    const deltaX = touch.clientX - touchStart.current.x;
    const deltaY = touch.clientY - touchStart.current.y;
    touchStart.current = null;

    if (Math.abs(deltaX) < 50 || Math.abs(deltaX) <= Math.abs(deltaY)) return;
    if (deltaX < 0) showNextSlide();
    else showPreviousSlide();
  };

  const slide = slides[activeSlide] || FALLBACK_SLIDES[0];
  const slideDestination = typeof slide.buttonUrl === 'string' ? slide.buttonUrl.trim() : '';
  const isInternalDestination = slideDestination.startsWith('/') && !slideDestination.startsWith('//');
  const isExternalDestination = /^https?:\/\//i.test(slideDestination);
  const hasSlideButton = Boolean(slide.buttonText?.trim()) && (isInternalDestination || isExternalDestination);

  return (
    <section
      className="relative min-h-[540px] sm:min-h-[620px] bg-charcoal overflow-hidden flex items-end touch-pan-y"
      aria-label="Joydeal featured collection slideshow"
      aria-roledescription="carousel"
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      onFocusCapture={() => setIsPaused(true)}
      onBlurCapture={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setIsPaused(false);
      }}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
    >
      <style>{`
        @keyframes joydeal-hero-background-zoom {
          from { transform: scale(1); }
          to { transform: scale(1.07); }
        }
      `}</style>

      {slides.map((item, index) => {
        const isActive = index === activeSlide;
        if (!loadedIndices.has(index)) {
          return null;
        }
        const slideKey = item.id || item.photoId || item.imageUrl || String(index);
        const rawSrc = item.imageUrl || item.src;
        const optimizedSrc = item.isFallback
          ? rawSrc
          : optimizeCloudinaryUrl(rawSrc, { width: 1600, crop: 'limit' });
        const responsiveSrcSet = item.isFallback
          ? item.srcSet
          : buildCloudinarySrcSet(rawSrc, [640, 960, 1280, 1600], { crop: 'limit' });

        return (
          <img
            key={slideKey}
            src={optimizedSrc}
            srcSet={responsiveSrcSet}
            sizes="100vw"
            alt={item.altText || item.title || 'Joydeal featured slideshow image'}
            aria-hidden={!isActive}
            width="1800"
            height="1200"
            decoding="async"
            loading={isActive ? 'eager' : 'lazy'}
            fetchpriority={isActive ? 'high' : 'low'}
            onLoad={() => markSlideReady(slideKey)}
            onError={() => markSlideReady(slideKey)}
            className="absolute inset-0 h-full w-full object-cover transition-opacity ease-in-out motion-reduce:transition-none"
            style={{
              opacity: isActive ? 0.65 : 0,
              transitionDuration: prefersReducedMotion ? '0ms' : '700ms',
              animation:
                isActive && !prefersReducedMotion
                  ? 'joydeal-hero-background-zoom 5s ease-out forwards'
                  : 'none',
            }}
          />
        );
      })}

      <div className="absolute inset-0 bg-gradient-to-t from-charcoal/90 via-charcoal/40 to-charcoal/15" />
      <div className="absolute inset-0 bg-gradient-to-r from-charcoal/80 via-charcoal/35 to-transparent" />

      <div
        className="absolute z-20 flex items-center gap-2 rounded-full border border-white/20 bg-black/35 px-2 py-1.5 backdrop-blur-sm"
        style={{ top: 'clamp(1rem, 2vw, 1.5rem)', right: 'clamp(1rem, 3vw, 2rem)' }}
      >
        <button
          type="button"
          onClick={showPreviousSlide}
          className="flex h-9 w-9 items-center justify-center rounded-full border border-white/40 text-white transition-colors hover:border-gold hover:bg-gold hover:text-charcoal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold"
          aria-label="Previous hero image"
        >
          <ChevronLeft className="h-5 w-5" aria-hidden="true" />
        </button>

        <div className="flex items-center gap-1.5 px-1" aria-label={`Slide ${activeSlide + 1} of ${slides.length}`}>
          {slides.map((item, index) => (
            <button
              key={item.id || item.photoId || item.imageUrl}
              type="button"
              onClick={() => setActiveSlide(index)}
              className={`h-2.5 rounded-full transition-all duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold motion-reduce:transition-none ${
                index === activeSlide ? 'w-5 bg-gold' : 'w-2.5 bg-white/55 hover:bg-white'
              }`}
              aria-label={`Go to hero image ${index + 1}: ${item.title || item.altText || `Slide ${index + 1}`}`}
              aria-current={index === activeSlide ? 'true' : undefined}
            />
          ))}
        </div>

        <button
          type="button"
          onClick={showNextSlide}
          className="flex h-9 w-9 items-center justify-center rounded-full border border-white/40 text-white transition-colors hover:border-gold hover:bg-gold hover:text-charcoal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold"
          aria-label="Next hero image"
        >
          <ChevronRight className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>

      <div className="relative max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 pb-14 sm:pb-20 pt-28">
        <div className="max-w-2xl space-y-5">
          <span className="inline-flex items-center gap-2 border border-white/25 bg-white/10 backdrop-blur px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.2em] text-white">
            <Sparkles className="w-3.5 h-3.5 text-gold" />
            Original Joydeal Studio Collection
          </span>
          {slide.title && (
            <h1 className="font-serif text-4xl sm:text-6xl lg:text-7xl font-medium text-white leading-[1.03]">
              {slide.title}
            </h1>
          )}
          {slide.description && (
            <p className="text-sm sm:text-base text-white/80 max-w-xl leading-relaxed">
              {slide.description}
            </p>
          )}
          {slide.isFallback ? (
            <div className="space-y-4 pt-2">
              <div className="flex flex-wrap gap-3">
                <Link to="/shop" className="btn-gold">
                  Shop Now <ArrowRight className="w-4 h-4" />
                </Link>
                <Link
                  to="/categories"
                  className="inline-flex items-center gap-2 border border-white/65 text-white px-6 py-3 text-xs font-semibold uppercase tracking-[0.14em] hover:bg-white hover:text-charcoal transition-colors"
                >
                  Explore Collections
                </Link>
              </div>
              <p className="text-[11px] uppercase tracking-[0.16em] text-white/70">
                300 GSM Matte Stock · Shatterproof Acrylic Front · Free Prepaid Delivery Above ₹499
              </p>
            </div>
          ) : hasSlideButton && (
            <div className="flex flex-wrap gap-3 pt-2">
              {isInternalDestination ? (
                <Link to={slideDestination} className="btn-gold">
                  {slide.buttonText} <ArrowRight className="w-4 h-4" />
                </Link>
              ) : (
                <a
                  href={slideDestination}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-gold"
                >
                  {slide.buttonText} <ArrowRight className="w-4 h-4" />
                </a>
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
