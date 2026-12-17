import { ListMusic, Play, Shuffle } from 'lucide-react';
import { EmptyState, ErrorState } from '../components/Feedback';
import { SectionHeader } from '../components/SectionHeader';
import { ChartGridSkeleton } from '../components/Skeletons';
import { SongCard } from '../components/SongCard';
import { SongRow } from '../components/SongRow';
import { useCatalog } from '../contexts/CatalogContext';
import { usePlayer } from '../contexts/PlayerContext';
import { CHART_NAV_LABELS, CHART_TYPES, type ChartType } from '../types';
import { songKey } from '../utils/format';

export function ChartsPage({ type }: { type: ChartType }) {
  const { charts, retryChart } = useCatalog();
  const { playQueue } = usePlayer();

  const entry = charts[type];
  const label = CHART_NAV_LABELS[type];
  const list = entry.data?.list ?? [];
  const loading = entry.status === 'idle' || entry.status === 'loading';
  const hasError = entry.status === 'error';
  const playable = entry.status === 'ready' && list.length > 0;

  const handlePlayAll = () => {
    if (!list.length) return;
    playQueue(list, 0);
  };

  const handleShufflePlay = () => {
    if (!list.length) return;
    const randomIndex = Math.floor(Math.random() * list.length);
    playQueue(list, randomIndex, { shuffle: true });
  };

  return (
    <div className="chart-page">
      <header className="chart-header">
        <div className="chart-header__title-row">
          <h1>{label}</h1>
          {entry.status === 'ready' ? <span className="chart-header__count">共 {list.length} 首</span> : null}
        </div>
        <div className="chart-header__actions">
          <button type="button" className="btn btn--primary" onClick={handlePlayAll} disabled={!playable}>
            <Play size={15} fill="currentColor" aria-hidden="true" />
            播放全部
          </button>
          <button type="button" className="btn btn--ghost" onClick={handleShufflePlay} disabled={!playable}>
            <Shuffle size={15} aria-hidden="true" />
            随机播放
          </button>
        </div>
        <nav className="chart-tabs" aria-label="榜单">
          {CHART_TYPES.map((chartType) => {
            const active = chartType === type;
            return (
              <a
                key={chartType}
                href={`#/chart/${chartType}`}
                className={`chart-tab ${active ? 'is-active' : ''}`.trim()}
                aria-current={active ? 'page' : undefined}
              >
                {CHART_NAV_LABELS[chartType]}
              </a>
            );
          })}
        </nav>
      </header>

      {loading ? (
        <ChartGridSkeleton count={8} />
      ) : hasError ? (
        <div className="panel chart-message">
          <ErrorState
            message={entry.error?.message || '加载失败'}
            onRetry={() => retryChart(type)}
          />
        </div>
      ) : !playable ? (
        <div className="panel chart-message">
          <EmptyState
            icon={<ListMusic size={24} />}
            title="暂无数据"
            action={
              <button type="button" className="btn btn--soft btn--sm" onClick={() => retryChart(type)}>
                刷新
              </button>
            }
          />
        </div>
      ) : (
        <>
          <div className="song-grid chart-podium" aria-label={`${label}前三名`}>
            {list.slice(0, 3).map((song, index) => (
              <SongCard key={songKey(song)} song={song}  rank={index + 1} />
            ))}
          </div>

          {list.length > 3 ? (
            <section aria-label="全部歌曲">
              <SectionHeader title="全部歌曲" />
              <div className="result-panel">
                <div className="song-list-head" aria-hidden="true">
                  <span>#</span>
                  <span />
                  <span>歌曲 / 歌手</span>
                  <span>专辑</span>
                  <span />
                </div>
                <div className="song-rows">
                  {list.slice(3).map((song, index) => (
                    <SongRow key={songKey(song)} song={song}  rank={index + 4} />
                  ))}
                </div>
              </div>
            </section>
          ) : null}
        </>
      )}
    </div>
  );
}
