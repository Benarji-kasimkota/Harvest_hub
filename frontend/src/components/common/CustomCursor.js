import React, { useEffect, useRef, useState } from 'react';
import './CustomCursor.css';

// Only on devices with a real mouse, and not for people who ask for less motion
const canUseCustomCursor = () =>
  typeof window !== 'undefined' &&
  window.matchMedia?.('(hover: hover) and (pointer: fine)').matches &&
  !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

const CustomCursor = () => {
  const [enabled] = useState(canUseCustomCursor);
  const dotRef = useRef(null);
  const ringRef = useRef(null);

  useEffect(() => {
    if (!enabled) return undefined;
    document.body.classList.add('has-custom-cursor');

    const pos = { x: -100, y: -100 };
    const trail = { x: -100, y: -100 };
    let animId;
    let visible = false;

    const setClass = (name, on) => {
      dotRef.current?.classList.toggle(name, on);
      ringRef.current?.classList.toggle(name, on);
    };

    const move = (e) => {
      pos.x = e.clientX; pos.y = e.clientY;
      if (!visible) { visible = true; setClass('visible', true); trail.x = pos.x; trail.y = pos.y; }
      const el = e.target;
      setClass('hovering', !!(el.closest?.('button, a, [role="button"], .product-card')));
    };
    const down = () => setClass('clicking', true);
    const up = () => setClass('clicking', false);
    const leave = () => { visible = false; setClass('visible', false); };

    // One animation loop that moves the elements directly, instead of
    // re-rendering React 60 times a second
    const animate = () => {
      trail.x += (pos.x - trail.x) * 0.18;
      trail.y += (pos.y - trail.y) * 0.18;
      if (dotRef.current) dotRef.current.style.transform = `translate3d(${pos.x}px, ${pos.y}px, 0) translate(-50%, -50%)`;
      if (ringRef.current) ringRef.current.style.transform = `translate3d(${trail.x}px, ${trail.y}px, 0) translate(-50%, -50%)`;
      animId = requestAnimationFrame(animate);
    };
    animId = requestAnimationFrame(animate);

    window.addEventListener('mousemove', move, { passive: true });
    window.addEventListener('mousedown', down);
    window.addEventListener('mouseup', up);
    document.addEventListener('mouseleave', leave);
    return () => {
      cancelAnimationFrame(animId);
      document.body.classList.remove('has-custom-cursor');
      window.removeEventListener('mousemove', move);
      window.removeEventListener('mousedown', down);
      window.removeEventListener('mouseup', up);
      document.removeEventListener('mouseleave', leave);
    };
  }, [enabled]);

  if (!enabled) return null;
  return (
    <>
      <div ref={dotRef} className="cursor-dot" aria-hidden="true" />
      <div ref={ringRef} className="cursor-ring" aria-hidden="true" />
    </>
  );
};

export default CustomCursor;
