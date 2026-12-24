const abbreviations = new Set(['qc', 'nfc', 'uid', 'api']);

// Only use for system labels, not names, identifiers or free text.
export function codeLabel(value: string) {
  return value
    .replaceAll('_', ' ')
    .toLowerCase()
    .replace(/\b[a-z0-9]+\b/g, (word) =>
      abbreviations.has(word)
        ? word.toUpperCase()
        : word.charAt(0).toUpperCase() + word.slice(1),
    );
}

export function locationDisplayLabel(value: string | null) {
  return value?.replace(
    /^(PROCESS_AREA|TROLLEY|STORAGE|TRANSIT|COMPLETED|CANCELLED|UNASSIGNED)(?=$|\s*·)/,
    codeLabel,
  );
}

export function quantityUnitLabel(value: unknown) {
  if (value === 'KG') return 'kg';
  if (value === 'PIECES') return 'pieces';
  return typeof value === 'string' ? codeLabel(value) : '(unit not recorded)';
}
