import { useState } from 'react';
import { ListMusic, LogOut, Play, RefreshCw, Shuffle } from 'lucide-react';
import { EmptyState, ErrorState, Spinner } from '../components/Feedback';
import { SongRow } from '../components/SongRow';
import { SongRowsSkeleton } from '../components/Skeletons';
import { useAuth } from '../contexts/AuthContext';
import { usePlayer } from '../contexts/PlayerContext';
import { songKey } from '../utils/format';

export function LibraryPage() {
  const {
    user,
    authReady,
    openLogin,
    library,
    libraryTotal,
    libraryHasMore,
    libraryStatus,
    libraryError,
    libraryLoadingMore,
    libraryLoadMoreError,
    refreshLibrary,
    loadMoreLibrary,
    logout,
  } = useAuth();
  const { playQueue } = usePlayer();
  const [loggingOut, setLoggingOut] = useState(false);

  const handleLogout = async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      await logout();
    } finally {
      setLoggingOut(false);
    }
  };

  if (!authReady && !user) {
    return (
      <div className="library-page" aria-busy="true">
        <header className="library-head">
          <h1 className="library-head__title">我的歌单</h1>
        </header>
        <div className="result-panel">
          <SongRowsSkeleton count={8} />
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="library-page">
        <header className="library-head">
          <h1 className="library-head__title">我的歌单</h1>
        </header>
        <div className="panel library-guest">
          <EmptyState
            icon={<ListMusic size={24} />}
            title="登录后查看歌单"
            action={
              <button type="button" className="btn btn--primary library-login__cta" onClick={openLogin}>
                登录
              </button>
            }
          />
        </div>
      </div>
    );
  }

  const loadingFirst = (libraryStatus === 'loading' || libraryStatus === 'idle') && library.length === 0;
  const refreshing = libraryStatus === 'loading';
  const hasCache = library.length > 0;

  return (
    <div className="library-page">
      <header className="library-head">
        <h1 className="library-head__title">我的歌单</h1>

        <div className="library-head__side">
          <span className="library-head__stat">
            {loadingFirst ? (
              <>— 首</>
            ) : libraryHasMore ? (
              <>
                <strong>{library.length}</strong> / {libraryTotal} 首
              </>
            ) : (
              <>
                <strong>{library.length}</strong> 首
              </>
            )}
          </span>
          <div className="library-head__actions">
            <button
              type="button"
              className="btn btn--primary"
              onClick={() => playQueue(library, 0)}
              disabled={library.length === 0 || loadingFirst}
            >
              <Play size={15} fill="currentColor" aria-hidden="true" />
              播放全部
            </button>
            <button
              type="button"
              className="btn btn--ghost"
              onClick={() =>
                playQueue(library, Math.floor(Math.random() * Math.max(library.length, 1)), {
                  shuffle: true,
                })
              }
              disabled={library.length === 0 || loadingFirst}
            >
              <Shuffle size={15} aria-hidden="true" />
              随机播放
            </button>
            <button
              type="button"
              className="icon-btn icon-btn--outline"
              onClick={() => void refreshLibrary()}
              disabled={refreshing}
              aria-label="刷新歌单"
            >
              {refreshing ? <Spinner size={16} /> : <RefreshCw size={16} />}
            </button>
            <button
              type="button"
              className="icon-btn icon-btn--outline"
              onClick={() => void handleLogout()}
              disabled={loggingOut}
              aria-label="退出登录"
            >
              {loggingOut ? <Spinner size={16} /> : <LogOut size={16} />}
            </button>
          </div>
        </div>
      </header>

      {libraryStatus === 'error' ? (
        hasCache ? (
          <div className="library-warning" role="alert">
            <span>{libraryError || '歌单同步失败'}</span>
            <button type="button" className="btn btn--soft btn--sm" onClick={() => void refreshLibrary()}>
              重试
            </button>
          </div>
        ) : (
          <div className="result-panel result-panel--message">
            <ErrorState
              message={libraryError || '歌单加载失败'}
              onRetry={() => void refreshLibrary()}
            />
          </div>
        )
      ) : null}

      {loadingFirst ? (
        <div className="result-panel" aria-busy="true">
          <SongRowsSkeleton count={8} />
        </div>
      ) : !hasCache ? (
        libraryStatus === 'error' ? null : (
          <div className="panel library-guest">
            <EmptyState
              icon={<ListMusic size={24} />}
              title="歌单是空的"
              action={
                <a className="btn btn--primary" href="#/">
                  去发现音乐
                </a>
              }
            />
          </div>
        )
      ) : (
        <div className="result-panel">
          <div className="song-list-head" aria-hidden="true">
            <span>#</span>
            <span />
            <span>歌曲 / 歌手</span>
            <span>专辑</span>
            <span />
          </div>
          <div className="song-rows">
            {library.map((song, index) => (
              <SongRow key={songKey(song)} song={song} rank={index + 1} />
            ))}
          </div>

          <div className="load-more">
            {libraryHasMore ? (
              <div className="library-load-more">
                {libraryLoadMoreError ? (
                  <span className="library-load-more__error" role="alert">
                    {libraryLoadMoreError}
                  </span>
                ) : null}
                <button
                  type="button"
                  className="btn btn--soft"
                  onClick={() => void loadMoreLibrary()}
                  disabled={libraryLoadingMore}
                >
                  {libraryLoadingMore ? (
                    <>
                      <Spinner size={15} />
                      加载中
                    </>
                  ) : libraryLoadMoreError ? (
                    '重试'
                  ) : (
                    '加载更多'
                  )}
                </button>
              </div>
            ) : (
              <p className="load-more__end">已显示全部</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
