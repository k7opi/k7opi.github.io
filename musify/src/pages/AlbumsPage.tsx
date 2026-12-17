import { useState } from 'react';
import { Disc3 } from 'lucide-react';
import { AlbumCard } from '../components/AlbumCard';
import { EmptyState, ErrorState } from '../components/Feedback';
import { AlbumCardsSkeleton } from '../components/Skeletons';
import { useCatalog } from '../contexts/CatalogContext';
import { CHART_TYPES } from '../types';

const PAGE_SIZE = 24;

export function AlbumsPage() {
  const { albums, albumsStatus, albumsLoading, retryChart } = useCatalog();
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  const visibleAlbums = albums.slice(0, visibleCount);
  const hasMoreLocal = visibleCount < albums.length;
  const loading = albums.length === 0 && albumsLoading;
  const failed = albums.length === 0 && !albumsLoading && albumsStatus === 'error';

  const retryAll = () => {
    CHART_TYPES.forEach((type) => retryChart(type));
  };

  return (
    <div className="albums-page">
      <header className="page-head">
        <h1>专辑</h1>
        {albums.length > 0 ? <span className="page-head__count">共 {albums.length} 张</span> : null}
      </header>

      {loading ? (
        <AlbumCardsSkeleton count={8} />
      ) : failed ? (
        <div className="panel albums-message">
          <ErrorState message="加载失败" onRetry={retryAll} />
        </div>
      ) : albums.length === 0 ? (
        <div className="panel albums-message">
          <EmptyState
            icon={<Disc3 size={24} />}
            title="暂无专辑"
            action={
              <button type="button" className="btn btn--soft btn--sm" onClick={retryAll}>
                刷新
              </button>
            }
          />
        </div>
      ) : (
        <>
          <div className="album-grid album-grid--all">
            {visibleAlbums.map((album) => (
              <AlbumCard key={album.id} album={album} />
            ))}
          </div>

          <div className="load-more">
            {hasMoreLocal ? (
              <button
                type="button"
                className="btn btn--soft"
                onClick={() => setVisibleCount((count) => count + PAGE_SIZE)}
              >
                显示更多
              </button>
            ) : (
              <p className="load-more__end">已显示全部</p>
            )}
          </div>
        </>
      )}
    </div>
  );
}
