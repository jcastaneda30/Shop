import { act, renderHook } from '@testing-library/react';
import { useProgressiveGallery } from './useProgressiveGallery';

function loaded(gallery: { isLoaded: (index: number) => boolean }, imageCount: number) {
  return Array.from({ length: imageCount }, (_, index) => index).filter(gallery.isLoaded);
}

describe('useProgressiveGallery', () => {
  it('starts on the main image with the second one loaded', () => {
    const { result } = renderHook(() => useProgressiveGallery(5));

    expect(result.current.currentIndex).toBe(0);
    expect(loaded(result.current, 5)).toEqual([0, 1]);
  });

  it('loads only the main image when there is a single one', () => {
    const { result } = renderHook(() => useProgressiveGallery(1));

    expect(loaded(result.current, 1)).toEqual([0]);
  });

  it('loads nothing when there are no images', () => {
    const { result } = renderHook(() => useProgressiveGallery(0));

    expect(result.current.isLoaded(0)).toBe(false);
  });

  it('goTo loads the target and the next image, not the ones in between', () => {
    const { result } = renderHook(() => useProgressiveGallery(6));

    act(() => result.current.goTo(3));

    expect(result.current.currentIndex).toBe(3);
    expect(loaded(result.current, 6)).toEqual([0, 1, 3, 4]);
  });

  it('going back never lowers what is loaded', () => {
    const { result } = renderHook(() => useProgressiveGallery(6));

    act(() => result.current.goTo(3));
    act(() => result.current.goTo(1));

    expect(result.current.currentIndex).toBe(1);
    expect(loaded(result.current, 6)).toEqual([0, 1, 2, 3, 4]);
  });

  it('next and previous move one image and stop at the ends', () => {
    const { result } = renderHook(() => useProgressiveGallery(3));

    act(() => result.current.previous());
    expect(result.current.currentIndex).toBe(0);

    act(() => result.current.next());
    act(() => result.current.next());
    act(() => result.current.next());

    expect(result.current.currentIndex).toBe(2);
    expect(loaded(result.current, 3)).toEqual([0, 1, 2]);

    act(() => result.current.previous());
    expect(result.current.currentIndex).toBe(1);
  });

  it('never loads past the last image', () => {
    const { result } = renderHook(() => useProgressiveGallery(4));

    act(() => result.current.goTo(3));

    expect(loaded(result.current, 4)).toEqual([0, 1, 3]);
  });

  it('clamps goTo to the valid range', () => {
    const { result } = renderHook(() => useProgressiveGallery(4));

    act(() => result.current.goTo(10));
    expect(result.current.currentIndex).toBe(3);

    act(() => result.current.goTo(-2));
    expect(result.current.currentIndex).toBe(0);
  });
});
