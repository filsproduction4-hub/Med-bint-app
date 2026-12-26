export function formatCountFR(value: number): string {
  if (value >= 1_000_000) {
    const formatted = (value / 1_000_000).toFixed(1).replace('.', ',');
    return `${formatted.endsWith(',0') ? formatted.slice(0, -2) : formatted} M`;
  }
  if (value >= 1_000) {
    const formatted = (value / 1_000).toFixed(1).replace('.', ',');
    return `${formatted.endsWith(',0') ? formatted.slice(0, -2) : formatted} k`;
  }
  return value.toString();
}

export function formatTimeSec(sec: number): string {
  const clamped = Math.max(0, Math.floor(sec));
  const m = Math.floor(clamped / 60);
  const s = clamped % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}
