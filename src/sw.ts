import { CacheableResponsePlugin } from 'workbox-cacheable-response';
import { ExpirationPlugin } from 'workbox-expiration';
import { cleanupOutdatedCaches, createHandlerBoundToURL, precacheAndRoute } from 'workbox-precaching';
import type { PrecacheEntry } from 'workbox-precaching';
import { NavigationRoute, registerRoute } from 'workbox-routing';
import { CacheFirst } from 'workbox-strategies';

interface SwClients {
  matchAll(options?: {
    type?: 'window' | 'worker' | 'sharedworker' | 'all';
    includeUncontrolled?: boolean;
  }): Promise<
    Array<{
      url: string;
      focused?: boolean;
      focus: () => Promise<unknown>;
      navigate?: (url: string) => Promise<unknown>;
    }>
  >;
  openWindow(url: string): Promise<unknown>;
}

interface SwRegistration {
  showNotification(
    title: string,
    options?: NotificationOptions & { data?: { url?: string } }
  ): Promise<void>;
}

interface SwGlobalScope {
  __WB_MANIFEST: Array<PrecacheEntry | string>;
  skipWaiting: () => void;
  clients: SwClients;
  registration: SwRegistration;
  location: Location;
  addEventListener: (
    type: string,
    listener: (event: SwExtendableEvent) => void
  ) => void;
}

interface SwExtendableEvent extends Event {
  waitUntil: (promise: Promise<unknown>) => void;
  data?: {
    json: () => unknown;
    text: () => string;
  };
  notification?: Notification & {
    data?: { url?: string };
    close: () => void;
  };
}

/* oxlint-disable eslint/no-underscore-dangle */
const sw = self as unknown as SwGlobalScope;

cleanupOutdatedCaches();
precacheAndRoute((self as unknown as SwGlobalScope).__WB_MANIFEST || []);
/* oxlint-enable eslint/no-underscore-dangle */

registerRoute(
  ({ url }) => url.origin === 'https://fonts.googleapis.com',
  new CacheFirst({
    cacheName: 'google-fonts-cache',
    plugins: [
      new CacheableResponsePlugin({ statuses: [0, 200] }),
      new ExpirationPlugin({ maxEntries: 10, maxAgeSeconds: 60 * 60 * 24 * 365 }),
    ],
  })
);

registerRoute(
  ({ url }) => url.origin === 'https://fonts.gstatic.com',
  new CacheFirst({
    cacheName: 'gstatic-fonts-cache',
    plugins: [
      new CacheableResponsePlugin({ statuses: [0, 200] }),
      new ExpirationPlugin({ maxEntries: 10, maxAgeSeconds: 60 * 60 * 24 * 365 }),
    ],
  })
);

try {
  const navHandler = createHandlerBoundToURL('/index.html');
  registerRoute(
    new NavigationRoute(navHandler, {
      denylist: [/^\/api\//, /^\/guides\//],
    })
  );
} catch {
  // Dev mode without precached /index.html falls back cleanly to network.
}

sw.addEventListener('message', (event: SwExtendableEvent) => {
  const messageEvent = event as unknown as MessageEvent<{ type?: string }>;
  if (messageEvent.data && messageEvent.data.type === 'SKIP_WAITING') {
    sw.skipWaiting();
  }
});

sw.addEventListener('push', (event: SwExtendableEvent) => {
  let title = 'FORMA by Amstreem';
  let body = 'Your daily plan is ready.';
  let targetUrl = '/?autostart=1';
  let tag = 'forma-push';

  if (event.data) {
    try {
      const payload = event.data.json() as {
        title?: string;
        body?: string;
        url?: string;
        tag?: string;
      };
      if (typeof payload.title === 'string' && payload.title.trim()) title = payload.title.trim();
      if (typeof payload.body === 'string' && payload.body.trim()) body = payload.body.trim();
      if (typeof payload.url === 'string' && payload.url.startsWith('/')) targetUrl = payload.url;
      if (typeof payload.tag === 'string' && payload.tag.trim()) tag = payload.tag.trim();
    } catch {
      try {
        const text = event.data.text();
        if (text) body = text;
      } catch {
        // Fallback text
      }
    }
  }

  event.waitUntil(
    sw.registration.showNotification(title, {
      body,
      icon: '/pwa-192x192.png',
      badge: '/pwa-192x192.png',
      tag,
      data: { url: targetUrl },
    })
  );
});

sw.addEventListener('notificationclick', (event: SwExtendableEvent) => {
  event.notification?.close();
  const targetUrl =
    typeof event.notification?.data?.url === 'string' && event.notification.data.url.startsWith('/')
      ? event.notification.data.url
      : '/?autostart=1';

  event.waitUntil(
    (async () => {
      const windowClients = await sw.clients.matchAll({ type: 'window', includeUncontrolled: true });
      for (const client of windowClients) {
        if (client.url.startsWith(sw.location.origin)) {
          await client.focus();
          if (typeof client.navigate === 'function' && targetUrl !== '/') {
            try {
              await client.navigate(targetUrl);
            } catch {
              // Ignore restricted frames
            }
          }
          return;
        }
      }
      await sw.clients.openWindow(targetUrl);
    })()
  );
});
