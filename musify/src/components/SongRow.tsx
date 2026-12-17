import type { MouseEvent } from 'react';
import { Film, Heart, LockKeyhole, Pause, Play } from 'lucide-react';
import type { Song } from '../types';
import { useAuth } from '../contexts/AuthContext';
import { useMv } from '../contexts/MvContext';
import { usePlayer } from '../contexts/PlayerContext';
import { songKey } from '../utils/format';
import { Cover } from './Cover';
import { Equalizer } from './Equalizer';
import { Spinner } from './Feedback';

interface SongRowProps {
  song: Song;
  rank?: number;
}

export function SongRow({ song, rank }: SongRowProps) {
  const { play, isCurrent, isSongPlaying, isRestricted } = usePlayer();
  const { isFavorite, toggleFavorite, favoriteBusy } = useAuth();
  const { openMv } = useMv();

  const key = songKey(song);
  const current = isCurrent(song);
  const playingThis = isSongPlaying(song);
  const restricted = isRestricted(song);
  const liked = isFavorite(song);
  const busy = favoriteBusy.has(key);

  const handlePlay = () => {
    if (restricted) return;
    play(song);
  };

  const handleRowClick = (event: MouseEvent<HTMLDivElement>) => {
    const target = event.target as HTMLElement;
    if (target.closest('button, a, input')) return;
    handlePlay();
  };

  return (
    <div
      className={`song-row ${current ? 'is-current' : ''} ${restricted ? 'is-restricted' : ''}`.trim()}
      onClick={handleRowClick}
    >
      <div className="song-row__rank" aria-hidden="true">
        {current ? (
          <Equalizer active={playingThis} />
        ) : rank !== undefined ? (
          rank
        ) : null}
      </div>

      <button
        type="button"
        className="song-row__cover"
        onClick={(event) => {
          event.stopPropagation();
          handlePlay();
        }}
        disabled={restricted}
        aria-label={restricted ? `${song.name} 版权受限` : playingThis ? `暂停 ${song.name}` : `播放 ${song.name}`}
      >
        <Cover src={song.pic} alt={song.album || song.name} iconSize={18} />
        <span className="song-row__cover-overlay" aria-hidden="true">
          {restricted ? (
            <LockKeyhole size={15} />
          ) : playingThis ? (
            <Pause size={15} fill="currentColor" />
          ) : (
            <Play size={15} fill="currentColor" />
          )}
        </span>
      </button>

      <div className="song-row__main">
        <button
          type="button"
          className="song-row__title"
          onClick={(event) => {
            event.stopPropagation();
            handlePlay();
          }}
          disabled={restricted}
        >
          {song.name}
        </button>
        <p className="song-row__sub">
          <span className="song-row__artist">{song.artist}</span>
          {restricted ? <span className="song-row__restricted">版权受限</span> : null}
        </p>
      </div>

      <div className="song-row__album">{song.album || '—'}</div>

      <div className="song-row__actions">
        {song.mvid ? (
          <button
            type="button"
            className="icon-btn song-row__mv"
            onClick={(event) => {
              event.stopPropagation();
              openMv(song);
            }}
            aria-label={`播放《${song.name}》的 MV`}
          >
            <Film size={16} />
          </button>
        ) : null}
        <button
          type="button"
          className={`icon-btn song-row__like ${liked ? 'is-liked' : ''}`.trim()}
          onClick={(event) => {
            event.stopPropagation();
            void toggleFavorite(song);
          }}
          disabled={busy}
          aria-label={liked ? '取消收藏' : '收藏'}
          aria-pressed={liked}
        >
          {busy ? <Spinner size={15} /> : <Heart size={17} fill={liked ? 'currentColor' : 'none'} />}
        </button>
      </div>
    </div>
  );
}
