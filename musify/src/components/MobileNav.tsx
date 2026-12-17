import { BarChart3, Compass, Library, Search } from 'lucide-react';
import type { Route } from '../router';

const ACTIVE_ITEMS = new Set(['discover', 'albums', 'album']);

export function MobileNav({ route }: { route: Route }) {
  const discoverActive = ACTIVE_ITEMS.has(route.name);
  const searchActive = route.name === 'search';
  const chartActive = route.name === 'chart';
  const libraryActive = route.name === 'library';

  return (
    <nav className="mobile-nav" aria-label="底部导航">
      <a
        href="#/"
        className={`mobile-nav__item ${discoverActive ? 'is-active' : ''}`.trim()}
        aria-current={discoverActive ? 'page' : undefined}
      >
        <Compass size={21} aria-hidden="true" />
        <span>发现</span>
      </a>
      <a
        href="#/search"
        className={`mobile-nav__item ${searchActive ? 'is-active' : ''}`.trim()}
        aria-current={searchActive ? 'page' : undefined}
      >
        <Search size={21} aria-hidden="true" />
        <span>搜索</span>
      </a>
      <a
        href="#/chart/1"
        className={`mobile-nav__item ${chartActive ? 'is-active' : ''}`.trim()}
        aria-current={chartActive ? 'page' : undefined}
      >
        <BarChart3 size={21} aria-hidden="true" />
        <span>榜单</span>
      </a>
      <a
        href="#/library"
        className={`mobile-nav__item ${libraryActive ? 'is-active' : ''}`.trim()}
        aria-current={libraryActive ? 'page' : undefined}
      >
        <Library size={21} aria-hidden="true" />
        <span>我的</span>
      </a>
    </nav>
  );
}
