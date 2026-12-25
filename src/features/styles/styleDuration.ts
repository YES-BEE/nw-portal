// Blank means no target; valid values retain whole-second precision in the API.
export function durationSeconds(minutes?: string): number | null {
  if (!minutes?.trim()) return null;
  const seconds = Number(minutes) * 60;
  const rounded = Math.round(seconds);
  return !Number.isFinite(seconds) ||
    rounded < 1 ||
    rounded > 2147483647 ||
    Math.abs(seconds - rounded) > 0.000001
    ? Number.NaN
    : rounded;
}
export function durationMinutes(seconds?: number | null): string {
  return seconds == null ? '' : String(seconds / 60);
}
export function durationLabel(seconds: number): string {
  const minutes = Math.floor(seconds / 60),
    remainder = seconds % 60;
  return [minutes ? `${minutes} min` : '', remainder ? `${remainder} sec` : '']
    .filter(Boolean)
    .join(' ');
}
