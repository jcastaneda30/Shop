import { act, renderHook } from '@testing-library/react';
import { useProgressiveGallery } from './useProgressiveGallery';

describe('useProgressiveGallery', () => {
  it('starts on the main image with the second one loaded', () => {
    const { result } = renderHook(() => useProgressiveGallery(5));

    expect(result.current.currentIndex).toBe(0);
    expect(result.current.loadedUpTo).toBe(1);
  });

  it('loads only the main image when there is a single one', () => {
    const { result } = renderHook(() => useProgressiveGallery(1));

    expect(result.current.loadedUpTo).toBe(0);
  });

  it('loads nothing when there are no images', () => {
    const { result } = renderHook(() => useProgressiveGallery(0));

    expect(result.current.loadedUpTo).toBe(-1);
  });

  it('goTo loads the target and the next image', () => {
    const { result } = renderHook(() => useProgressiveGallery(6));

    act(() => result.current.goTo(3));

    expect(result.current.currentIndex).toBe(3);
    expect(result.current.loadedUpTo).toBe(4);
  });

  it('going back never lowers what is loaded', () => {
    const { result } = renderHook(() => useProgressiveGallery(6));

    act(() => result.current.goTo(3));
    act(() => result.current.goTo(1));

    expect(result.current.currentIndex).toBe(1);
    expect(result.current.loadedUpTo).toBe(4);
  });

  it('next and previous move one image and stop at the ends', () => {
    const { result } = renderHook(() => useProgressiveGallery(3));

    act(() => result.current.previous());
    expect(result.current.currentIndex).toBe(0);

    act(() => result.current.next());
    act(() => result.current.next());
    act(() => result.current.next());

    expect(result.current.currentIndex).toBe(2);
    expect(result.current.loadedUpTo).toBe(2);

    act(() => result.current.previous());
    expect(result.current.currentIndex).toBe(1);
  });

  it('never loads past the last image', () => {
    const { result } = renderHook(() => useProgressiveGallery(4));

    act(() => result.current.goTo(3));

    expect(result.current.loadedUpTo).toBe(3);
  });

  it('clamps goTo to the valid range', () => {
    const { result } = renderHook(() => useProgressiveGallery(4));

    act(() => result.current.goTo(10));
    expect(result.current.currentIndex).toBe(3);

    act(() => result.current.goTo(-2));
    expect(result.current.currentIndex).toBe(0);
  });
});
