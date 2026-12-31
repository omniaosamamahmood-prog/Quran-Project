/** Detect a table or column that the memorization migration has not created yet. */
export function isMissingSchemaError(error: {
  code?: string;
  message?: string;
} | null): boolean {
  if (!error) {
    return false;
  }
  if (
    error.code === "42P01" ||
    error.code === "42703" ||
    error.code === "PGRST204" ||
    error.code === "PGRST205"
  ) {
    return true;
  }
  const message = error.message ?? "";
  return /does not exist|schema cache|could not find/i.test(message);
}
