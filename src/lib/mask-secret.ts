export function maskApiKey(key: string): string {
  if (!key) return "";
  if (key.length <= 10) return "••••••••";
  return `${key.slice(0, 4)}••••${key.slice(-4)}`;
}

export function sanitizeAgentRow<T extends { apiKey: string }>(
  row: T,
): Omit<T, "apiKey"> & { apiKey: string; hasApiKey: boolean } {
  return {
    ...row,
    apiKey: maskApiKey(row.apiKey),
    hasApiKey: Boolean(row.apiKey),
  };
}
