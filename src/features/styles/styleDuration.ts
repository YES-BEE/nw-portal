// All three blank means no target. The API continues to receive total whole seconds.
export function durationSeconds(
  hours?: string,
  minutes?: string,
  seconds?: string,
): number | null {
  if (!hours?.trim() && !minutes?.trim() && !seconds?.trim()) return null;
  const hourValue = Number(hours?.trim() || 0);
  const minuteValue = Number(minutes?.trim() || 0);
  const secondValue = Number(seconds?.trim() || 0);
  const total = hourValue * 3600 + minuteValue * 60 + secondValue;
  return !Number.isSafeInteger(hourValue) ||
    !Number.isSafeInteger(minuteValue) ||
    !Number.isSafeInteger(secondValue) ||
    hourValue < 0 ||
    minuteValue < 0 ||
    minuteValue >= 60 ||
    secondValue < 0 ||
    secondValue >= 60 ||
    total < 1 ||
    total > 2147483647
    ? Number.NaN
    : total;
}
export function durationParts(seconds?: number | null): {
  durationHours: string;
  durationMinutes: string;
  durationSeconds: string;
} {
  return seconds == null
    ? { durationHours: '', durationMinutes: '', durationSeconds: '' }
    : {
        durationHours: String(Math.floor(seconds / 3600)),
        durationMinutes: String(Math.floor((seconds % 3600) / 60)),
        durationSeconds: String(seconds % 60),
      };
}
export function durationLabel(seconds: number): string {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const remainder = seconds % 60;
  return `${hours} hr ${minutes} min ${remainder} sec`;
}
