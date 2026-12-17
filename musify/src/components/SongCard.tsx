import { Heart, LockKeyhole, Pause, Play } from 'lucide-react';
import type { Song } from '../types';
import { useAuth } from '../contexts/AuthContext';
import { usePlayer } from '../contexts/PlayerContext';
import { songKey } from '../utils/format';
import { Cover } from './Cover';
import { Spinner } from './Feedback';

interface SongCardProps {
  song: Song;
  rank?: number;
}

export function SongCard({ song, rank }: SongCardProps) {
  const { play, isSongPlaying, isRestricted } = usePlayer();
  const { isFavorite, toggleFavorite, favoriteBusy } = useAuth();

  const key = songKey(song);
  const playingThis = isSongPlaying(song);
  const restricted = isRestricted(song);
  const liked = isFavorite(song);
  const busy = favoriteBusy.has(key);

  const handlePlay = () => {
    if (restricted) return;
    play(song);
  };

  return (
    <article className={`song-card ${playingThis ? 'is-playing' : ''} ${restricted ? 'is-restricted' : ''}`.trim()}>
      <div className="song-card__art">
        <button
          type="button"
          className="song-card__art-hit"
          onClick={handlePlay}
          disabled={restricted}
          aria-label={restricted ? `${song.name} 版权受限` : playingThis ? `暂停 ${song.name}` : `播放 ${song.name}`}
        >
          <Cover src={song.pic} alt={song.album || song.name} iconSize={32} />
          {!restricted ? (
            <span className="song-card__play" aria-hidden="true">
              {playingThis ? <Pause size={18} fill="currentColor" /> : <Play size={18} fill="currentColor" />}
            </span>
          ) : null}
        </button>

        {rank !== undefined ? (
          <span className="song-card__rank" aria-hidden="true">
            {rank}
          </span>
        ) : null}

        {restricted ? (
          <span className="song-card__lock">
            <LockKeyhole size={12} aria-hidden="true" />
            版权受限
          </span>
        ) : null}

        <button
          type="button"
          className={`icon-btn song-card__like ${liked ? 'is-liked' : ''}`.trim()}
          onClick={() => void toggleFavorite(song)}
          disabled={busy}
          aria-label={liked ? '取消收藏' : '收藏'}
          aria-pressed={liked}
        >
          {busy ? <Spinner size={15} /> : <Heart size={16} fill={liked ? 'currentColor' : 'none'} />}
        </button>
      </div>

      <div className="song-card__meta">
        <button type="button" className="song-card__title" onClick={handlePlay} disabled={restricted}>
          {song.name}
        </button>
        <p className="song-card__artist">{song.artist}</p>
      </div>
    </article>
  );
}
