import { useEffect, useState } from 'react';
import type { ChartType, Source } from './types';

export type Route =
  | { name: 'discover' }
  | { name: 'search'; q: string; source: Source | null }
  | { name: 'chart'; type: ChartType }
  | { name: 'albums' }
  | { name: 'album'; id: string }
  | { name: 'library' }
  | { name: 'register' }
  | { name: 'notfound' };

const SOURCES: Source[] = ['kuwo', 'netease', 'qq'];

function asSource(value: string | null): Source | null {
  return value && (SOURCES as string[]).includes(value) ? (value as Source) : null;
}

function asChartType(value: string | null): ChartType | null {
  if (value === '1' || value === '2' || value === '3' || value === '4') {
    return Number(value) as ChartType;
  }
  return null;
}

export function parseHash(hash: string): Route {
  const raw = hash.replace(/^#\/?/, '');
  if (!raw) return { name: 'discover' };

  const [pathPart, queryPart = ''] = raw.split('?');
  const segments = pathPart.split('/').filter(Boolean);
  const params = new URLSearchParams(queryPart);
  const head = segments[0] || '';

  switch (head) {
    case '':
    case 'discover':
      return { name: 'discover' };
    case 'search':
      return {
        name: 'search',
        q: (params.get('q') || '').trim(),
        source: asSource(params.get('source')),
      };
    case 'chart': {
      const type = asChartType(segments[1] || params.get('type'));
      if (type) return { name: 'chart', type };
      return { name: 'chart', type: 1 };
    }
    case 'albums':
      return { name: 'albums' };
    case 'album': {
      const id = params.get('id') || '';
      return id ? { name: 'album', id } : { name: 'albums' };
    }
    case 'library':
      return { name: 'library' };
    case 'register':
      return { name: 'register' };
    default:
      return { name: 'notfound' };
  }
}

export function navigate(to: string): void {
  const target = to.startsWith('#') ? to : `#${to.startsWith('/') ? to : `/${to}`}`;
  if (window.location.hash === target) {
    window.dispatchEvent(new HashChangeEvent('hashchange'));
    return;
  }
  window.location.hash = target;
}

export function buildSearchPath(q: string, source?: Source | null): string {
  const params = new URLSearchParams();
  if (q.trim()) params.set('q', q.trim());
  if (source) params.set('source', source);
  const query = params.toString();
  return `/search${query ? `?${query}` : ''}`;
}

export function buildAlbumPath(id: string): string {
  return `/album?id=${encodeURIComponent(id)}`;
}

export function routeKey(route: Route): string {
  switch (route.name) {
    case 'search':
      return `search:${route.q}:${route.source ?? ''}`;
    case 'chart':
      return `chart:${route.type}`;
    case 'album':
      return `album:${route.id}`;
    default:
      return route.name;
  }
}

export function useHashRoute(): Route {
  const [route, setRoute] = useState<Route>(() => parseHash(window.location.hash));

  useEffect(() => {
    if (!window.location.hash) {
      window.history.replaceState(null, '', '#/');
    }
    const onChange = () => setRoute(parseHash(window.location.hash));
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);

  return route;
}
