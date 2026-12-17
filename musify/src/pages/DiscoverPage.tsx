import { ArrowUpRight, Disc3, Heart, Pause, Play, Radio, Sparkles } from 'lucide-react';
import { AlbumCard } from '../components/AlbumCard';
import { Cover } from '../components/Cover';
import { EmptyState, ErrorState, Spinner } from '../components/Feedback';
import { SectionHeader } from '../components/SectionHeader';
import { AlbumCardsSkeleton, SongCardsSkeleton, SongRowsSkeleton } from '../components/Skeletons';
import { SongCard } from '../components/SongCard';
import { SongRow } from '../components/SongRow';
import { useAuth } from '../contexts/AuthContext';
import { useCatalog } from '../contexts/CatalogContext';
import { usePlayer } from '../contexts/PlayerContext';
import { CHART_TYPES, type ChartType } from '../types';
import { songKey } from '../utils/format';

const CHART_HOT: ChartType = 1;
const CHART_FRESH: ChartType = 3;
const CHART_DOUYIN: ChartType = 4;

export function DiscoverPage() {
  const { charts, albums, albumsStatus, albumsLoading, retryChart } = useCatalog();
  const { play, isSongPlaying, isRestricted } = usePlayer();
  const { isFavorite, toggleFavorite, favoriteBusy } = useAuth();

  const hot = charts[CHART_HOT];
  const fresh = charts[CHART_FRESH];
  const douyin = charts[CHART_DOUYIN];

  const hotList = hot.data?.list ?? [];
  const freshList = fresh.data?.list ?? [];
  const douyinList = douyin.data?.list ?? [];

  const heroSong = hotList[0] ?? null;
  const heroLoading = hot.status === 'idle' || hot.status === 'loading';
  const heroEmpty = hot.status === 'ready' && !heroSong;
  const heroError = hot.status === 'error';

  const heroLiked = heroSong ? isFavorite(heroSong) : false;
  const heroBusy = heroSong ? favoriteBusy.has(songKey(heroSong)) : false;
  const heroRestricted = heroSong ? isRestricted(heroSong) : false;
  const heroPlaying = heroSong ? isSongPlaying(heroSong) : false;

  const handleHeroPlay = () => {
    if (!heroSong || heroRestricted) return;
    play(heroSong);
  };

  const retryAlbums = () => {
    CHART_TYPES.forEach((type) => retryChart(type));
  };

  const showHotSection = hot.status !== 'error' && !heroEmpty;

  return (
    <div className="discover">
      {heroLoading ? (
        <section className="hero hero--loading" aria-label="加载中">
          <div className="skeleton hero__art-skeleton" />
          <div className="hero__copy">
            <div className="skeleton skeleton--line" style={{ width: 64 }} />
            <div className="skeleton skeleton--title" />
            <div className="skeleton skeleton--line" style={{ width: '38%' }} />
            <div className="skeleton skeleton--button" />
          </div>
        </section>
      ) : heroError ? (
        <section className="hero hero--state">
          <ErrorState
            compact
            message={hot.error?.message || '加载失败'}
            onRetry={() => retryChart(CHART_HOT)}
          />
        </section>
      ) : heroEmpty || !heroSong ? (
        <section className="hero hero--state">
          <EmptyState
            compact
            icon={<Radio size={24} />}
            title="暂无数据"
            action={
              <button type="button" className="btn btn--soft btn--sm" onClick={() => retryChart(CHART_HOT)}>
                刷新
              </button>
            }
          />
        </section>
      ) : (
        <section className="hero" aria-labelledby="hero-title">
          <div className="hero__art">
            <button
              type="button"
              className="hero__art-hit"
              onClick={handleHeroPlay}
              disabled={heroRestricted}
              aria-label={heroRestricted ? '版权受限' : heroPlaying ? '暂停播放' : '播放'}
            >
              <Cover src={heroSong.pic} alt={heroSong.album || heroSong.name} eager iconSize={48} />
              {!heroRestricted ? (
                <span className="hero__play" aria-hidden="true">
                  {heroPlaying ? <Pause size={22} fill="currentColor" /> : <Play size={22} fill="currentColor" />}
                </span>
              ) : null}
            </button>
          </div>

          <div className="hero__copy">
            <span className="hero__label">今日主打</span>
            <h1
              id="hero-title"
              className={`hero__title ${heroSong.name.length > 10 ? 'hero__title--long' : ''}`.trim()}
            >
              {heroSong.name}
            </h1>
            <p className="hero__meta">
              {heroSong.artist}
              {heroSong.album ? ` · ${heroSong.album}` : ''}
            </p>
            <div className="hero__actions">
              <button
                type="button"
                className="btn btn--primary btn--lg"
                onClick={handleHeroPlay}
                disabled={heroRestricted}
              >
                {heroRestricted ? '版权受限' : heroPlaying ? '暂停' : '播放'}
              </button>
              <button
                type="button"
                className="btn btn--ghost btn--lg"
                onClick={() => void toggleFavorite(heroSong)}
                disabled={heroBusy}
                aria-pressed={heroLiked}
              >
                {heroBusy ? <Spinner size={16} /> : <Heart size={17} fill={heroLiked ? 'currentColor' : 'none'} aria-hidden="true" />}
                {heroLiked ? '已收藏' : '收藏'}
              </button>
            </div>
          </div>
        </section>
      )}

      {showHotSection ? (
        <section className="home-section" aria-labelledby="home-hot-title">
          <SectionHeader
            id="home-hot-title"
            title="热歌榜"
            action={
              <a className="text-link" href="#/chart/1">
                全部
                <ArrowUpRight size={14} aria-hidden="true" />
              </a>
            }
          />
          {heroLoading ? (
            <SongCardsSkeleton count={5} />
          ) : hotList.length === 0 ? (
            <EmptyState compact icon={<Radio size={22} />} title="暂无数据" />
          ) : (
            <div className="song-grid song-grid--five">
              {hotList.slice(0, 5).map((song) => (
                <SongCard key={songKey(song)} song={song}  />
              ))}
            </div>
          )}
        </section>
      ) : null}

      <section className="home-section" aria-labelledby="home-album-title">
        <SectionHeader
          id="home-album-title"
          title="专辑"
          action={
            <a className="text-link" href="#/albums">
              全部
              <ArrowUpRight size={14} aria-hidden="true" />
            </a>
          }
        />
        {albums.length > 0 ? (
          <div className="album-grid album-grid--home">
            {albums.slice(0, 4).map((album) => (
              <AlbumCard key={album.id} album={album} />
            ))}
          </div>
        ) : albumsLoading ? (
          <AlbumCardsSkeleton count={4} />
        ) : albumsStatus === 'error' ? (
          <ErrorState compact message="加载失败" onRetry={retryAlbums} />
        ) : (
          <EmptyState compact icon={<Disc3 size={22} />} title="暂无专辑" />
        )}
      </section>

      <div className="home-split">
        <section className="home-panel" aria-labelledby="home-fresh-title">
          <SectionHeader
            id="home-fresh-title"
            title="新歌榜"
            action={
              <a className="text-link" href="#/chart/3">
                全部
                <ArrowUpRight size={14} aria-hidden="true" />
              </a>
            }
          />
          {fresh.status === 'idle' || fresh.status === 'loading' ? (
            <SongRowsSkeleton count={5} />
          ) : fresh.status === 'error' ? (
            <ErrorState compact message="加载失败" onRetry={() => retryChart(CHART_FRESH)} />
          ) : freshList.length === 0 ? (
            <EmptyState compact icon={<Sparkles size={22} />} title="暂无数据" />
          ) : (
            <div className="song-rows song-rows--panel">
              {freshList.slice(0, 5).map((song, index) => (
                <SongRow key={songKey(song)} song={song}  rank={index + 1} />
              ))}
            </div>
          )}
        </section>

        <section className="home-panel" aria-labelledby="home-douyin-title">
          <SectionHeader
            id="home-douyin-title"
            title="抖音热歌"
            action={
              <a className="text-link" href="#/chart/4">
                全部
                <ArrowUpRight size={14} aria-hidden="true" />
              </a>
            }
          />
          {douyin.status === 'idle' || douyin.status === 'loading' ? (
            <SongRowsSkeleton count={5} />
          ) : douyin.status === 'error' ? (
            <ErrorState compact message="加载失败" onRetry={() => retryChart(CHART_DOUYIN)} />
          ) : douyinList.length === 0 ? (
            <EmptyState compact icon={<Sparkles size={22} />} title="暂无数据" />
          ) : (
            <div className="song-rows song-rows--panel">
              {douyinList.slice(0, 5).map((song, index) => (
                <SongRow key={songKey(song)} song={song}  rank={index + 1} />
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
