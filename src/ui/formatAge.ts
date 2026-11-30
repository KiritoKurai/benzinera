// Antiguitat de dades llegible: min → h → dies. Rellotge en futur o data invàlida mai trenquen la UI.
export function formatAge(fetchedAt: number, now = Date.now()): string | null {
  if (!Number.isFinite(fetchedAt) || fetchedAt <= 0) return null;
  const min = Math.round((now - fetchedAt) / 60000);
  if (min < 1) return 'ara mateix';
  if (min < 90) return `fa ${min} min`;
  const h = Math.round(min / 60);
  if (h < 23) return `fa ${h} h`;
  const d = Math.round(h / 24);
  return `fa ${d} ${d === 1 ? 'dia' : 'dies'}`;
}
