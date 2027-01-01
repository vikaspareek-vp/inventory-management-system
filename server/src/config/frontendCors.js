import cors from 'cors';

export function frontendCors(clientUrl) {
  const value = clientUrl?.trim();
  const url = URL.canParse(value) ? new URL(value) : null;
  if (!url || !['http:', 'https:'].includes(url.protocol) || url.hostname.includes('*') ||
      (value !== url.origin && value !== url.origin + '/')) {
    throw new Error('Set CLIENT_URL to one frontend origin, for example http://localhost:3000');
  }

  return cors({ origin: [url.origin], exposedHeaders: ['Retry-After'] });
}
