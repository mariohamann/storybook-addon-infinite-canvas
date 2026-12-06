export function preventBrowserPinch(target: Document) {
  function onWheel(event: WheelEvent) {
    if (event.ctrlKey) event.preventDefault();
  }
  function onTouchMove(event: TouchEvent) {
    if (event.touches.length > 1) event.preventDefault();
  }
  function onGesture(event: Event) {
    event.preventDefault();
  }
  target.addEventListener('wheel', onWheel, { passive: false });
  target.addEventListener('touchmove', onTouchMove, { passive: false });
  target.addEventListener('gesturestart', onGesture, { passive: false });
  target.addEventListener('gesturechange', onGesture, { passive: false });
  return () => {
    target.removeEventListener('wheel', onWheel);
    target.removeEventListener('touchmove', onTouchMove);
    target.removeEventListener('gesturestart', onGesture);
    target.removeEventListener('gesturechange', onGesture);
  };
}
