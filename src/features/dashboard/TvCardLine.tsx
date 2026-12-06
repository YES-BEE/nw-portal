import { useLayoutEffect, useRef } from 'react';
import { Box, Typography } from '@mui/material';

// TV cards have no hover or click interaction: long text remains readable in place.
export function TvCardLine({
  text,
  component = 'p',
  className = '',
}: {
  text: string;
  component?: 'p' | 'h3';
  className?: string;
}) {
  const viewport = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const container = viewport.current;
    const content = track.current;
    if (!container || !content) return;
    let active = true;
    const measure = () => {
      if (!active) return;
      const overflow = Math.max(0, content.scrollWidth - container.clientWidth);
      container.style.setProperty('--tv-line-overflow', `${-overflow}px`);
      container.classList.toggle('is-overflowing', overflow > 1);
    };
    measure();
    const observer =
      typeof ResizeObserver === 'undefined'
        ? null
        : new ResizeObserver(measure);
    observer?.observe(container);
    observer?.observe(content);
    window.addEventListener('resize', measure);
    void document.fonts?.ready.then(measure);
    return () => {
      active = false;
      observer?.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, []);
  return (
    <Box
      ref={viewport}
      className={`station-card-line ${className}`}
      title={text}
    >
      <Typography component={component}>
        <Box component="span" ref={track}>
          {text}
        </Box>
      </Typography>
    </Box>
  );
}
