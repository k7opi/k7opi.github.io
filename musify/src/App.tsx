import { useEffect } from 'react';
import { Compass } from 'lucide-react';
import { EmptyState } from './components/Feedback';
import { LoginModal } from './components/LoginModal';
import { MobileHeader } from './components/MobileHeader';
import { MobileNav } from './components/MobileNav';
import { NowPlaying } from './components/NowPlaying';
import { PlayerDock } from './components/PlayerDock';
import { QueuePanel } from './components/QueuePanel';
import { Sidebar } from './components/Sidebar';
import { TopBar } from './components/TopBar';
import { useAuth } from './contexts/AuthContext';
import { usePlayer } from './contexts/PlayerContext';
import { AlbumDetailPage } from './pages/AlbumDetailPage';
import { AlbumsPage } from './pages/AlbumsPage';
import { ChartsPage } from './pages/ChartsPage';
import { DiscoverPage } from './pages/DiscoverPage';
import { LibraryPage } from './pages/LibraryPage';
import { RegisterPage } from './pages/RegisterPage';
import { SearchPage } from './pages/SearchPage';
import { routeKey, useHashRoute, type Route } from './router';
import { CHART_NAV_LABELS } from './types';

function pageTitle(route: Route): string {
  switch (route.name) {
    case 'discover':
      return 'Musify';
    case 'search':
      return route.q ? `${route.q} - 搜索 - Musify` : '搜索 - Musify';
    case 'chart':
      return `${CHART_NAV_LABELS[route.type]} - Musify`;
    case 'albums':
      return '专辑 - Musify';
    case 'album':
      return '专辑 - Musify';
    case 'library':
      return '我的歌单 - Musify';
    case 'register':
      return '注册 - Musify';
    default:
      return '页面不存在 - Musify';
  }
}

function renderRoute(route: Route) {
  switch (route.name) {
    case 'discover':
      return <DiscoverPage />;
    case 'search':
      return <SearchPage q={route.q} source={route.source} />;
    case 'chart':
      return <ChartsPage type={route.type} />;
    case 'albums':
      return <AlbumsPage />;
    case 'album':
      return <AlbumDetailPage id={route.id} />;
    case 'library':
      return <LibraryPage />;
    case 'register':
      return <RegisterPage />;
    default:
      return (
        <div className="panel not-found">
          <EmptyState
            icon={<Compass size={24} />}
            title="页面不存在"
            action={
              <a className="btn btn--primary" href="#/">
                返回首页
              </a>
            }
          />
        </div>
      );
  }
}

export function App() {
  const route = useHashRoute();
  const { loginOpen } = useAuth();
  const { currentSong, nowPlayingOpen, queueOpen } = usePlayer();
  const key = routeKey(route);

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  }, [key]);

  useEffect(() => {
    document.title = pageTitle(route);
  }, [route]);

  return (
    <div className={`app ${currentSong ? 'has-player' : ''}`.trim()}>
      <Sidebar route={route} />
      <div className="app__main">
        <TopBar route={route} />
        <MobileHeader />
        <main className="page page-enter" key={key}>
          {renderRoute(route)}
        </main>
      </div>

      <MobileNav route={route} />
      <PlayerDock />

      {queueOpen && currentSong ? <QueuePanel /> : null}
      {loginOpen ? <LoginModal /> : null}
      {nowPlayingOpen && currentSong ? <NowPlaying /> : null}
    </div>
  );
}
