import '@testing-library/jest-dom';

// jsdom has no PointerEvent, so fireEvent.pointerDown would lose clientX. A MouseEvent
// subclass carries the coordinates the swipe handlers read.
if (typeof window.PointerEvent === 'undefined') {
  class PointerEventPolyfill extends MouseEvent {
    readonly pointerId: number;
    readonly pointerType: string;

    constructor(type: string, init: PointerEventInit = {}) {
      super(type, init);
      this.pointerId = init.pointerId ?? 1;
      this.pointerType = init.pointerType ?? 'touch';
    }
  }
  Object.assign(window, { PointerEvent: PointerEventPolyfill });
}
