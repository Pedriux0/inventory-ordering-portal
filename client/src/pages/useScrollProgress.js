import { useEffect, useState } from 'react'

const SAVED = 'home-motion';

// motion follows the device's "reduce motion" setting until the visitor picks for themselves
export function useMotion() {
  const [motion, setMotion] = useState(() => {
    const saved = localStorage.getItem(SAVED);
    if (saved) return saved === 'on';
    return !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  function toggle() {
    localStorage.setItem(SAVED, motion ? 'off' : 'on');
    setMotion(!motion);
  }
  return [motion, toggle];
}

const clamp = (n) => Math.min(1, Math.max(0, n));

// Follows how far an element has moved through the window, 0 to 1, in both scroll directions.
// The number goes to css as --p, so moving things does not re-render React.
//   measure(rect, windowHeight) returns the progress, or null to leave the element alone
//   steps + onStep: also report which of N equal steps we are in (onStep must be stable, like a setState).
//   restStep is the step to go back to when motion is switched off
// With motion off it does nothing, and the css shows the finished state.
export function useScrollProgress(ref, motion, measure, steps, onStep, restStep) {
  useEffect(() => {
    if (!motion) return undefined;
    const element = ref.current;
    let frame = 0;

    function update() {
      frame = 0;
      const progress = measure(element.getBoundingClientRect(), window.innerHeight);
      if (progress === null) return;
      const p = clamp(progress);
      element.style.setProperty('--p', p.toFixed(4));
      if (onStep) onStep(Math.min(steps - 1, Math.floor(p * steps)));
    }
    function queue() {
      if (!frame) frame = requestAnimationFrame(update);
    }

    update();
    window.addEventListener('scroll', queue, { passive: true });
    window.addEventListener('resize', queue);
    return () => {
      cancelAnimationFrame(frame);
      element.style.removeProperty('--p');
      if (onStep) onStep(restStep);
      window.removeEventListener('scroll', queue);
      window.removeEventListener('resize', queue);
    };
  }, [ref, motion, measure, steps, onStep, restStep]);
}
