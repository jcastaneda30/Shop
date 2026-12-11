import { useCallback, useState } from 'react';

type GalleryState = { currentIndex: number; loadedIndexes: readonly number[] };

function withLoaded(loadedIndexes: readonly number[], index: number, lastIndex: number): number[] {
  const wanted = [index, index + 1].filter((candidate) => candidate <= lastIndex);
  return [...new Set([...loadedIndexes, ...wanted])];
}

function show(state: GalleryState, index: number, lastIndex: number): GalleryState {
  const currentIndex = Math.min(Math.max(index, 0), Math.max(lastIndex, 0));
  return { currentIndex, loadedIndexes: withLoaded(state.loadedIndexes, currentIndex, lastIndex) };
}

// Decides which gallery images are real <img> elements: the one on screen and the next one.
// State controls it instead of loading="lazy", because browsers treat horizontal carousels
// differently. Images already loaded stay loaded, so going back never downloads again, and
// a jump with the dots skips the images in between.
export function useProgressiveGallery(imageCount: number) {
  const lastIndex = imageCount - 1;
  const [state, setState] = useState<GalleryState>(() => ({
    currentIndex: 0,
    loadedIndexes: imageCount > 0 ? withLoaded([], 0, lastIndex) : [],
  }));

  const goTo = useCallback((index: number) => setState((current) => show(current, index, lastIndex)), [lastIndex]);
  const next = useCallback(
    () => setState((current) => show(current, current.currentIndex + 1, lastIndex)),
    [lastIndex],
  );
  const previous = useCallback(
    () => setState((current) => show(current, current.currentIndex - 1, lastIndex)),
    [lastIndex],
  );
  const isLoaded = useCallback((index: number) => state.loadedIndexes.includes(index), [state.loadedIndexes]);

  return { currentIndex: state.currentIndex, isLoaded, goTo, next, previous };
}
