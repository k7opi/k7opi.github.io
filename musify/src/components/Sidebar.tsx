import { useState } from 'react';
import {
  AudioLines,
  Compass,
  Disc3,
  Flame,
  Hash,
  ListMusic,
  LogOut,
  Search,
  Sparkles,
  TrendingUp,
  UserRound,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import type { Route } from '../router';
import { CHART_TYPES, CHART_NAV_LABELS, type ChartType } from '../types';
import { Spinner } from './Feedback';

const CHART_ICONS: Record<ChartType, typeof Flame> = {
  1: Flame,
  2: TrendingUp,
  3: Sparkles,
  4: Hash,
};

export function BrandMark({ size = 'md' }: { size?: 'md' | 'sm' }) {
  return (
    <span className={`brand-mark brand-mark--${size}`} aria-hidden="true">
      <AudioLines size={size === 'sm' ? 16 : 18} strokeWidth={2.4} />
    </span>
  );
}

export function BrandLockup({ compact = false }: { compact?: boolean }) {
  return (
    <a className={`brand ${compact ? 'brand--compact' : ''}`.trim()} href="#/" aria-label="Musify 首页">
      <BrandMark size={compact ? 'sm' : 'md'} />
      <span className="brand__word">Musify</span>
    </a>
  );
}

export function Sidebar({ route }: { route: Route }) {
  const { user, openLogin, logout, libraryTotal, favoriteBusy } = useAuth();
  const [loggingOut, setLoggingOut] = useState(false);

  const isDiscover = route.name === 'discover';
  const isSearch = route.name === 'search';
  const isAlbums = route.name === 'albums' || route.name === 'album';
  const isLibrary = route.name === 'library';

  const handleLogout = async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      await logout();
    } finally {
      setLoggingOut(false);
    }
  };

  return (
    <aside className="sidebar" aria-label="主导航">
      <div className="sidebar__brand">
        <BrandLockup />
      </div>

      <nav className="sidebar__nav">
        <div className="sidebar__group">
          <a href="#/" className={`nav-link ${isDiscover ? 'is-active' : ''}`.trim()} aria-current={isDiscover ? 'page' : undefined}>
            <Compass size={17} aria-hidden="true" />
            <span>发现</span>
          </a>
          <a href="#/search" className={`nav-link ${isSearch ? 'is-active' : ''}`.trim()} aria-current={isSearch ? 'page' : undefined}>
            <Search size={17} aria-hidden="true" />
            <span>搜索</span>
          </a>
          <a href="#/albums" className={`nav-link ${isAlbums ? 'is-active' : ''}`.trim()} aria-current={isAlbums ? 'page' : undefined}>
            <Disc3 size={17} aria-hidden="true" />
            <span>专辑</span>
          </a>
        </div>

        <div className="sidebar__divider" aria-hidden="true" />

        <div className="sidebar__group">
          {CHART_TYPES.map((type) => {
            const Icon = CHART_ICONS[type];
            const active = route.name === 'chart' && route.type === type;
            return (
              <a
                key={type}
                href={`#/chart/${type}`}
                className={`nav-link ${active ? 'is-active' : ''}`.trim()}
                aria-current={active ? 'page' : undefined}
              >
                <Icon size={17} aria-hidden="true" />
                <span>{CHART_NAV_LABELS[type]}</span>
              </a>
            );
          })}
        </div>

        <div className="sidebar__divider" aria-hidden="true" />

        <div className="sidebar__group">
          <a href="#/library" className={`nav-link ${isLibrary ? 'is-active' : ''}`.trim()} aria-current={isLibrary ? 'page' : undefined}>
            <ListMusic size={17} aria-hidden="true" />
            <span>我的歌单</span>
            {user && libraryTotal > 0 ? <span className="nav-link__count">{libraryTotal}</span> : null}
          </a>
        </div>
      </nav>

      <div className="sidebar__footer">
        {user ? (
          <div className="sidebar-user">
            <span className="avatar" aria-hidden="true">
              {user.username.slice(0, 1).toUpperCase()}
            </span>
            <span className="sidebar-user__name">{user.username}</span>
            <button
              type="button"
              className="icon-btn sidebar-user__logout"
              onClick={() => void handleLogout()}
              disabled={loggingOut || favoriteBusy.size > 0}
              aria-label="退出登录"
            >
              {loggingOut ? <Spinner size={15} /> : <LogOut size={16} />}
            </button>
          </div>
        ) : (
          <button type="button" className="sidebar-user sidebar-user--guest" onClick={openLogin}>
            <span className="avatar avatar--ghost" aria-hidden="true">
              <UserRound size={15} />
            </span>
            <span className="sidebar-user__name">登录</span>
          </button>
        )}
      </div>
    </aside>
  );
}
