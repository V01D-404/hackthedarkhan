import { createHash, timingSafeEqual } from 'node:crypto';
import { forbidden, notFound } from './http';

const digest = (value: string) => createHash('sha256').update(value).digest();

export function requireOperationsSecret(req: Request, secret: string | undefined) {
  if (!secret || secret.length < 32) throw notFound();
  if (!timingSafeEqual(digest(req.headers.get('authorization') ?? ''), digest('Bearer ' + secret))) throw forbidden();
}
