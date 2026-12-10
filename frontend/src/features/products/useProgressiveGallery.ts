import { useCallback, useState } from 'react';

type GalleryState = { currentIndex: number; loadedUpTo: number };

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max);
}

// Decides which gallery images are real <img> elements: the one on screen and the next one.
// State controls it instead of loading="lazy", because browsers treat horizontal carousels
// differently. Images already loaded stay loaded, so going back never downloads again.
export function useProgressiveGallery(imageCount: number) {
  const lastIndex = imageCount - 1;
  const [state, setState] = useState<GalleryState>({
    currentIndex: 0,
    loadedUpTo: Math.min(1, lastIndex),
  });

  const goTo = useCallback(
    (index: number) => {
      setState((previous) => {
        const currentIndex = clamp(index, 0, Math.max(lastIndex, 0));
        return {
          currentIndex,
          loadedUpTo: Math.max(previous.loadedUpTo, Math.min(currentIndex + 1, lastIndex)),
        };
      });
    },
    [lastIndex],
  );

  const next = useCallback(() => {
    setState((previous) => {
      const currentIndex = Math.min(previous.currentIndex + 1, Math.max(lastIndex, 0));
      return {
        currentIndex,
        loadedUpTo: Math.max(previous.loadedUpTo, Math.min(currentIndex + 1, lastIndex)),
      };
    });
  }, [lastIndex]);

  const previous = useCallback(() => {
    setState((current) => ({ ...current, currentIndex: Math.max(current.currentIndex - 1, 0) }));
  }, []);

  return { ...state, goTo, next, previous };
}
