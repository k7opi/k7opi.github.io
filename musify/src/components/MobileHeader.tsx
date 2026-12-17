import { Search } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { BrandLockup } from './Sidebar';

export function MobileHeader() {
  const { user, openLogin } = useAuth();

  return (
    <header className="mobile-header">
      <BrandLockup compact />
      <div className="mobile-header__actions">
        <a className="icon-btn" href="#/search" aria-label="搜索">
          <Search size={20} />
        </a>
        {user ? (
          <a className="avatar avatar--sm" href="#/library" aria-label="我的歌单">
            {user.username.slice(0, 1).toUpperCase()}
          </a>
        ) : (
          <button type="button" className="btn btn--primary btn--sm" onClick={openLogin}>
            登录
          </button>
        )}
      </div>
    </header>
  );
}
