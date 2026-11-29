const fallback = '/builder';
const internalOrigin = 'https://htd.invalid';

export function safeReturnPath(value: string | null): string {
  if (!value?.startsWith('/') || value.startsWith('//') || /[\\\u0000-\u001f\u007f]/.test(value)) return fallback;
  const destination = new URL(value, internalOrigin);
  if (destination.origin !== internalOrigin || destination.pathname.startsWith('/api/')) return fallback;
  return destination.pathname + destination.search + destination.hash;
}
