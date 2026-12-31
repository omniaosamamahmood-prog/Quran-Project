/**
 * Folds Arabic letter variants for matching only. Surah names themselves
 * are always rendered exactly as they come from the dataset.
 */
export function normalizeSurahSearch(value: string): string {
  return value
    .replace(/[\u064B-\u0652\u0670\u06D6-\u06ED]/g, "")
    .replace(/[\u0622\u0623\u0625\u0671]/g, "\u0627")
    .replace(/\u0649/g, "\u064A")
    .replace(/\u0629/g, "\u0647")
    .replace(/\u0640/g, "")
    .toLowerCase()
    .trim();
}

/** Accepts Arabic-Indic digits when searching by surah number. */
export function toLatinDigits(value: string): string {
  return value.replace(/[\u0660-\u0669]/g, (digit) =>
    String(digit.charCodeAt(0) - 0x0660),
  );
}

export function surahMatchesQuery(
  surah: { number: number; name: string },
  query: string,
): boolean {
  const trimmed = query.trim();
  if (trimmed === "") {
    return true;
  }

  const needle = normalizeSurahSearch(trimmed);
  const digits = toLatinDigits(trimmed);
  return (
    normalizeSurahSearch(surah.name).includes(needle) ||
    String(surah.number).startsWith(digits)
  );
}
