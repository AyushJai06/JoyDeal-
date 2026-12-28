export function getNextAdjacentSlideIndex(activeSlide, slideCount) {
  if (!Number.isInteger(slideCount) || slideCount <= 1) return null;
  const normalizedActive = ((Number(activeSlide) || 0) % slideCount + slideCount) % slideCount;
  return (normalizedActive + 1) % slideCount;
}

/**
 * Determines which hero slide indices should mount `<img src>` in the DOM.
 * - Initial render before Display Panel API completes: mounts only Slide 0 so off-screen fallback images do not download.
 * - After slides load: mounts active slide + previously loaded slides, and waits for activeSlideReady
 *   before preloading the single next adjacent slide for smooth transitions.
 */
export function resolveRenderedHeroIndices({
  slideCount,
  activeSlide,
  isSlidesLoaded,
  activeSlideReady,
  previouslyLoadedIndices = [],
} = {}) {
  if (!Number.isInteger(slideCount) || slideCount <= 0) {
    return new Set();
  }

  const normalizedActive = ((Number(activeSlide) || 0) % slideCount + slideCount) % slideCount;
  if (!isSlidesLoaded) {
    return new Set([0]);
  }

  const nextSet = new Set();
  for (const idx of previouslyLoadedIndices) {
    if (Number.isInteger(idx) && idx >= 0 && idx < slideCount) {
      nextSet.add(idx);
    }
  }
  nextSet.add(normalizedActive);

  if (activeSlideReady && slideCount > 1) {
    const adjacent = getNextAdjacentSlideIndex(normalizedActive, slideCount);
    if (adjacent !== null) {
      nextSet.add(adjacent);
    }
  }

  return nextSet;
}
