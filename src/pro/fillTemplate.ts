/** Ersetzt {name}-Platzhalter in uebersetzten Texten. */
export const fillTemplate = (text: string, vars: Record<string, string | number>): string =>
  text.replace(/\{(\w+)\}/g, (m, key: string) => (key in vars ? String(vars[key]) : m));
