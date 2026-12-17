import { useEffect, useState, type FormEvent } from 'react';
import { LogOut, Search, X } from 'lucide-react';
import { LAST_SOURCE_STORAGE_KEY } from '../api/client';
import { useAuth } from '../contexts/AuthContext';
import { buildSearchPath, navigate, type Route } from '../router';
import type { Source } from '../types';
import { Spinner } from './Feedback';

function readLastSource(): Source {
  try {
    const raw = localStorage.getItem(LAST_SOURCE_STORAGE_KEY);
    if (raw === 'kuwo' || raw === 'netease' || raw === 'qq') return raw;
  } catch {
    /* ignore */
  }
  return 'kuwo';
}

export function TopBar({ route }: { route: Route }) {
  const { user, openLogin, logout } = useAuth();
  const [query, setQuery] = useState(route.name === 'search' ? route.q : '');
  const [loggingOut, setLoggingOut] = useState(false);

  useEffect(() => {
    setQuery(route.name === 'search' ? route.q : '');
  }, [route]);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const keyword = query.trim();
    const source = route.name === 'search' ? route.source ?? readLastSource() : readLastSource();
    navigate(buildSearchPath(keyword, source));
  };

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
    <header className="topbar">
      <form className="topbar__search" role="search" onSubmit={handleSubmit}>
        <Search size={16} className="topbar__search-icon" aria-hidden="true" />
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="搜索歌曲、歌手"
          aria-label="搜索歌曲、歌手"
          autoComplete="off"
          enterKeyHint="search"
        />
        {query ? (
          <button
            type="button"
            className="topbar__clear"
            onClick={() => setQuery('')}
            aria-label="清空"
          >
            <X size={14} />
          </button>
        ) : null}
        <button type="submit" className="topbar__submit">
          搜索
        </button>
      </form>

      <div className="topbar__right">
        {user ? (
          <div className="topbar-user">
            <span className="avatar avatar--sm" aria-hidden="true">
              {user.username.slice(0, 1).toUpperCase()}
            </span>
            <span className="topbar-user__name">{user.username}</span>
            <button
              type="button"
              className="icon-btn"
              onClick={() => void handleLogout()}
              disabled={loggingOut}
              aria-label="退出登录"
            >
              {loggingOut ? <Spinner size={15} /> : <LogOut size={16} />}
            </button>
          </div>
        ) : (
          <button type="button" className="btn btn--ghost btn--sm" onClick={openLogin}>
            登录
          </button>
        )}
      </div>
    </header>
  );
}
