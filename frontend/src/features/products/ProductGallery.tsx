import { ChevronLeft, ChevronRight, ImageOff } from 'lucide-react';
import { useRef, type KeyboardEvent, type PointerEvent } from 'react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import type { Image } from '@/services/apiTypes';
import { useProgressiveGallery } from './useProgressiveGallery';

export const SWIPE_THRESHOLD_PX = 50;

type ProductGalleryProps = {
  images: Image[];
  productName: string;
};

export function ProductGallery({ images, productName }: ProductGalleryProps) {
  const { currentIndex, loadedUpTo, goTo, next, previous } = useProgressiveGallery(images.length);
  const swipeStartX = useRef<number | null>(null);

  if (images.length === 0) {
    return (
      <div
        role="img"
        aria-label="No image available"
        className="flex aspect-square w-full items-center justify-center rounded-xl bg-muted"
      >
        <ImageOff aria-hidden="true" className="size-10 text-muted-foreground" />
      </div>
    );
  }

  const hasControls = images.length > 1;

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === 'ArrowRight') {
      event.preventDefault();
      next();
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault();
      previous();
    }
  }

  function handlePointerDown(event: PointerEvent<HTMLDivElement>) {
    swipeStartX.current = event.clientX;
  }

  function handlePointerUp(event: PointerEvent<HTMLDivElement>) {
    if (swipeStartX.current === null) {
      return;
    }
    const distance = event.clientX - swipeStartX.current;
    swipeStartX.current = null;
    if (distance <= -SWIPE_THRESHOLD_PX) {
      next();
    } else if (distance >= SWIPE_THRESHOLD_PX) {
      previous();
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <div
        role="region"
        aria-roledescription="carousel"
        aria-label={`${productName} images`}
        tabIndex={0}
        onKeyDown={handleKeyDown}
        onPointerDown={handlePointerDown}
        onPointerUp={handlePointerUp}
        onPointerCancel={() => (swipeStartX.current = null)}
        className="relative touch-pan-y overflow-hidden rounded-xl bg-muted outline-none select-none focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <div
          className="flex transition-transform duration-300 ease-out motion-reduce:transition-none"
          style={{ transform: `translateX(-${currentIndex * 100}%)` }}
        >
          {images.map((image, index) => (
            <div
              key={image.url}
              className="aspect-square w-full shrink-0"
              aria-hidden={index !== currentIndex || undefined}
            >
              {index <= loadedUpTo ? (
                <img
                  src={image.url}
                  alt={image.altText}
                  width={image.width}
                  height={image.height}
                  draggable={false}
                  {...(index === 0 ? { fetchPriority: 'high' as const } : { decoding: 'async' as const })}
                  className="size-full object-cover"
                />
              ) : (
                <div className="size-full bg-muted" />
              )}
            </div>
          ))}
        </div>
        {hasControls && (
          <>
            <Button
              variant="secondary"
              size="icon"
              aria-label="Previous image"
              onClick={previous}
              disabled={currentIndex === 0}
              className="absolute top-1/2 left-2 hidden -translate-y-1/2 sm:inline-flex"
            >
              <ChevronLeft aria-hidden="true" />
            </Button>
            <Button
              variant="secondary"
              size="icon"
              aria-label="Next image"
              onClick={next}
              disabled={currentIndex === images.length - 1}
              className="absolute top-1/2 right-2 hidden -translate-y-1/2 sm:inline-flex"
            >
              <ChevronRight aria-hidden="true" />
            </Button>
          </>
        )}
      </div>
      {hasControls && (
        <div className="flex justify-center gap-1">
          {images.map((image, index) => (
            <button
              key={image.url}
              type="button"
              aria-label={`Image ${index + 1} of ${images.length}`}
              aria-current={index === currentIndex || undefined}
              onClick={() => goTo(index)}
              className="flex size-6 items-center justify-center rounded-full outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              <span
                aria-hidden="true"
                className={cn(
                  'size-2 rounded-full transition-colors',
                  index === currentIndex ? 'bg-foreground' : 'bg-foreground/25',
                )}
              />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
