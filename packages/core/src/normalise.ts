import crypto from 'node:crypto';

export function normaliseRecText(text: string): string {
  return String(text || '')
    .replace(/<[^>]+>/g, ' ')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

export function computeVersionHash(code: string, level: number, recText: string): string {
  const norm = normaliseRecText(recText);
  return crypto.createHash('sha256').update(`${code}|${level}|${norm}`).digest('hex');
}
