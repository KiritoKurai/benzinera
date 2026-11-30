// Normalització del HTML de les fonts de descomptes. PURA (sense dependències) perquè
// els tests de node la poden importar i els hash base es calculen amb la mateixa funció.
export function normalize(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/(href|src)=(["'])([^"']*?)\?[^"']*\2/gi, '$1=$2$3$2') // fora query strings anti-cau
    .replace(/\s+/g, ' ')
    .trim();
}
