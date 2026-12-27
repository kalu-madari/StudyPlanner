export function toPdfFileUrl(rawPathOrUrl: string): string {
  const trimmed = rawPathOrUrl.trim();
  if (!trimmed) return '';

  const normalized = trimmed
    .replace(/^file:\/\/\//i, '')
    .replace(/\\/g, '/');

  const segments = normalized.split('/').map((segment, index) => {
    if (index === 0 && /^[a-zA-Z]:$/.test(segment)) {
      return segment;
    }
    return encodeURIComponent(segment);
  });

  return `file:///${segments.join('/')}`;
}
