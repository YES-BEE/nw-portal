import { useLayoutEffect, useRef } from 'react';
import { Box, Typography } from '@mui/material';

export interface TvDetailField {
  label: string;
  value: string;
  alert?: boolean;
}

export function TvCardDetails({ fields }: { fields: TvDetailField[] }) {
  const viewport = useRef<HTMLDivElement>(null);
  const fieldsGroup = useRef<HTMLDListElement>(null);
  useLayoutEffect(() => {
    const element = viewport.current;
    const content = fieldsGroup.current;
    if (!element || !content) return;
    let active = true;
    const measure = () => {
      if (!active) return;
      // The trailing gap belongs to the loop, not the visible fields.
      const loopGap =
        Number.parseFloat(getComputedStyle(content).paddingRight) || 0;
      element.classList.toggle(
        'is-overflowing',
        content.scrollWidth - loopGap > element.clientWidth + 1,
      );
    };
    measure();
    const observer =
      typeof ResizeObserver === 'undefined'
        ? null
        : new ResizeObserver(measure);
    observer?.observe(element);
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
    <Box ref={viewport} className="station-card-details station-details-ticker">
      <Box className="station-details-track">
        {[false, true].map((copy) => (
          <Box
            key={String(copy)}
            component="dl"
            ref={copy ? undefined : fieldsGroup}
            role="group"
            aria-label="Lot details"
            aria-hidden={copy || undefined}
            className="station-details-group"
          >
            {fields.map((field, index) => (
              <Box
                key={`${field.label}:${index}`}
                className={`station-detail-field${field.alert ? ' is-alert' : ''}`}
              >
                <Typography component="dt" className="station-detail-label">
                  {field.label}:
                </Typography>
                <Typography component="dd" className="station-detail-value">
                  {field.value}
                </Typography>
              </Box>
            ))}
          </Box>
        ))}
      </Box>
    </Box>
  );
}
