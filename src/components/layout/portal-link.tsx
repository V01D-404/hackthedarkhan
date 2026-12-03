'use client';
import NextLink from 'next/link';
import { useSyncExternalStore, type ComponentProps } from 'react';
import { portalHref, PORTALS_ENABLED } from '@/lib/portals';

const subscribe = () => () => {};
const snapshot = () => window.location.hostname;
const serverSnapshot = () => '';
export function usePortalHost() {
  return useSyncExternalStore(subscribe, snapshot, serverSnapshot);
}
export function PortalLink({ href, prefetch, ...props }: ComponentProps<typeof NextLink>) {
  const host = usePortalHost();
  const target = typeof href === 'string' ? portalHref(href, host) : href;
  return <NextLink {...props} href={target} prefetch={typeof target === 'string' && target.startsWith('https://') ? false : prefetch} />;
}
export function navigatePortal(router: { replace: (href: string) => void }, path: string) {
  const target = portalHref(path, window.location.hostname, PORTALS_ENABLED);
  if (target !== path) window.location.replace(target);
  else router.replace(path);
}
