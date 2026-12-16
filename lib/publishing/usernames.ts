/** "@ana, loja.x @ana" -> ["ana", "loja.x"] */
export function parseUsernames(text: string): string[] {
  const names = text.split(/[\s,;]+/).map((n) => n.replace(/^@+/, "").toLowerCase()).filter(Boolean)
  return [...new Set(names)]
}
