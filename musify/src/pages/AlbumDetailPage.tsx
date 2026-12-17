import { ArrowLeft, ArrowUpRight, Disc3, Play, Shuffle } from 'lucide-react';
import { Cover } from '../components/Cover';
import { EmptyState, ErrorState } from '../components/Feedback';
import { SectionHeader } from '../components/SectionHeader';
import { SongRow } from '../components/SongRow';
import { useCatalog } from '../contexts/CatalogContext';
import { usePlayer } from '../contexts/PlayerContext';
import { buildSearchPath } from '../router';
import { CHART_TYPES } from '../types';
import { songKey } from '../utils/format';

export function AlbumDetailPage({ id }: { id: string }) {
  const { getAlbum, albumsStatus, albumsLoading, retryChart } = useCatalog();
  const { playQueue } = usePlayer();
  const album = getAlbum(id);

  if (!album) {
    if (albumsLoading) {
      return (
        <div className="album-detail" aria-busy="true">
          <span className="back-link back-link--static">
            <ArrowLeft size={15} aria-hidden="true" />
            返回专辑
          </span>
          <div className="album-head album-head--skeleton">
            <div className="skeleton album-head__art-skeleton" />
            <div className="album-head__copy">
              <div className="skeleton skeleton--title" />
              <div className="skeleton skeleton--line" style={{ width: '32%' }} />
              <div className="skeleton skeleton--button" />
            </div>
          </div>
        </div>
      );
    }

    if (albumsStatus === 'error') {
      return (
        <div className="album-detail">
          <a className="back-link" href="#/albums">
            <ArrowLeft size={15} aria-hidden="true" />
            返回专辑
          </a>
          <div className="panel albums-message">
            <ErrorState
              message="加载失败"
              onRetry={() => CHART_TYPES.forEach((type) => retryChart(type))}
            />
          </div>
        </div>
      );
    }

    return (
      <div className="album-detail">
        <a className="back-link" href="#/albums">
          <ArrowLeft size={15} aria-hidden="true" />
          返回专辑
        </a>
        <div className="panel albums-message">
          <EmptyState
            icon={<Disc3 size={24} />}
            title="未找到该专辑"
            action={
              <a className="btn btn--soft btn--sm" href="#/albums">
                返回专辑
              </a>
            }
          />
        </div>
      </div>
    );
  }

  const firstSource = album.sourceList[0] ?? 'kuwo';
  const songs = album.songs;
  const searchHref = `#${buildSearchPath(album.name, firstSource)}`;

  const handlePlayAll = () => playQueue(songs, 0);
  const handleShuffle = () => {
    const randomIndex = Math.floor(Math.random() * songs.length);
    playQueue(songs, randomIndex, { shuffle: true });
  };

  return (
    <div className="album-detail">
      <a className="back-link" href="#/albums">
        <ArrowLeft size={15} aria-hidden="true" />
        返回专辑
      </a>

      <header className="album-head">
        <Cover src={album.pic} alt={album.name} className="album-head__cover" eager iconSize={44} />
        <div className="album-head__copy">
          <h1>{album.name}</h1>
          <p className="album-head__meta">
            {album.artist} · {songs.length} 首歌曲
          </p>
          <div className="album-head__actions">
            <button type="button" className="btn btn--primary" onClick={handlePlayAll}>
              <Play size={15} fill="currentColor" aria-hidden="true" />
              播放全部
            </button>
            <button type="button" className="btn btn--ghost" onClick={handleShuffle}>
              <Shuffle size={15} aria-hidden="true" />
              随机播放
            </button>
          </div>
        </div>
      </header>

      <section aria-label="歌曲列表">
        <SectionHeader
          title="歌曲"
          action={
            <a className="text-link" href={searchHref}>
              搜索完整专辑
              <ArrowUpRight size={14} aria-hidden="true" />
            </a>
          }
        />
        <div className="result-panel">
          <div className="song-list-head" aria-hidden="true">
            <span>#</span>
            <span />
            <span>歌曲 / 歌手</span>
            <span>专辑</span>
            <span />
          </div>
          <div className="song-rows">
            {songs.map((song, index) => (
              <SongRow key={songKey(song)} song={song}  rank={index + 1} />
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
