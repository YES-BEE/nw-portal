import { useEffect, useRef, useState } from 'react';

export function useTvRotation(onRotate?: () => void) {
  const [seconds, setSeconds] = useState(0);
  const rotate = useRef(onRotate);
  useEffect(() => {
    rotate.current = onRotate;
  }, [onRotate]);
  useEffect(() => {
    let elapsed = 0;
    const timer = setInterval(() => {
      elapsed += 1;
      setSeconds(elapsed);
      if (elapsed % 15 === 0) rotate.current?.();
    }, 1000);
    return () => clearInterval(timer);
  }, []);
  return {
    rotationTick: Math.floor(seconds / 15),
    nextPageSeconds: 15 - (seconds % 15),
  };
}
