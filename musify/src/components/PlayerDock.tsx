import { useState, type CSSProperties } from 'react';
import {
  Heart,
  List,
  Pause,
  Play,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { MODE_LABEL, usePlayer } from '../contexts/PlayerContext';
import { useAuth } from '../contexts/AuthContext';
import { formatTime, songKey } from '../utils/format';
import { Cover } from './Cover';
import { Spinner } from './Feedback';
import { RangeSlider, SeekSlider } from './Sliders';

export function PlayerDock() {
  const {
    currentSong: song,
    isPlaying,
    isBuffering,
    currentTime,
    duration,
    volume,
    muted,
    playMode,
    playError,
    queueOpen,
    setNowPlayingOpen,
    setQueueOpen,
    togglePlay,
    playNext,
    playPrev,
    seek,
    setVolume,
    toggleMute,
    cyclePlayMode,
    isRestricted,
  } = usePlayer();
  const { isFavorite, toggleFavorite, favoriteBusy } = useAuth();
  const [busyLike, setBusyLike] = useState(false);

  if (!song) return null;

  const key = songKey(song);
  const liked = isFavorite(song);
  const likeBusy = favoriteBusy.has(key) || busyLike;
  const restricted = isRestricted(song);
  const active = isPlaying || isBuffering;
  const progress = duration > 0 ? Math.min(100, Math.max(0, (currentTime / duration) * 100)) : 0;
  const ModeIcon = playMode === 'shuffle' ? Shuffle : playMode === 'one' ? Repeat1 : Repeat;
  const modeLabel = MODE_LABEL[playMode];
  const volumeMuted = muted || volume === 0;

  const openNowPlaying = () => setNowPlayingOpen(true);

  const handleLike = async () => {
    if (likeBusy) return;
    setBusyLike(true);
    try {
      await toggleFavorite(song);
    } finally {
      setBusyLike(false);
    }
  };

  return (
    <footer
      className="player-dock"
      aria-label="播放控制"
      style={{ '--dock-progress': `${progress}%` } as CSSProperties}
    >
      <div className="player-dock__mobile-progress" aria-hidden="true">
        <span />
      </div>

      <div className="player-dock__inner">
        <div className="player-dock__track">
          <button
            type="button"
            className="player-dock__cover"
            onClick={openNowPlaying}
            aria-label="打开正在播放"
          >
            <Cover src={song.pic} alt={song.album || song.name} iconSize={18} />
          </button>

          <div className="player-dock__info">
            <button type="button" className="player-dock__title" onClick={openNowPlaying}>
              {song.name}
            </button>
            <p className={`player-dock__sub ${playError ? 'is-error' : ''}`.trim()}>
              {playError || song.artist}
            </p>
          </div>

          <button
            type="button"
            className={`icon-btn player-dock__like ${liked ? 'is-liked' : ''}`.trim()}
            onClick={() => void handleLike()}
            disabled={likeBusy}
            aria-label={liked ? '取消收藏' : '收藏'}
            aria-pressed={liked}
          >
            {likeBusy ? <Spinner size={15} /> : <Heart size={17} fill={liked ? 'currentColor' : 'none'} />}
          </button>
        </div>

        <div className="player-dock__center">
          <div className="dock-controls">
            <button
              type="button"
              className={`icon-btn dock-mode ${playMode !== 'loop' ? 'is-on' : ''}`.trim()}
              onClick={cyclePlayMode}
              aria-label={`播放模式：${modeLabel}`}
            >
              <ModeIcon size={16} />
            </button>
            <button type="button" className="icon-btn" onClick={playPrev} aria-label="上一首">
              <SkipBack size={19} fill="currentColor" />
            </button>
            <button
              type="button"
              className={`dock-play ${isBuffering ? 'is-buffering' : ''}`.trim()}
              onClick={togglePlay}
              disabled={restricted}
              aria-label={active ? '暂停' : '播放'}
            >
              <span className="play-icon-stack">
                {isPlaying ? (
                  <Pause size={18} fill="currentColor" />
                ) : (
                  <Play size={18} fill="currentColor" className="dock-play__icon" />
                )}
                {isBuffering ? <Spinner size={18} className="play-icon-stack__spinner" /> : null}
              </span>
            </button>
            <button type="button" className="icon-btn" onClick={playNext} aria-label="下一首">
              <SkipForward size={19} fill="currentColor" />
            </button>
          </div>

          <div className="dock-progress">
            <span className="dock-time">{formatTime(currentTime)}</span>
            <SeekSlider
              value={currentTime}
              max={duration}
              onSeek={seek}
              disabled={duration <= 0}
              ariaLabel="播放进度"
              className="range--dock"
            />
            <span className="dock-time">{duration > 0 ? formatTime(duration) : '--:--'}</span>
          </div>
        </div>

        <div className="player-dock__extra">
          <button
            type="button"
            className={`icon-btn dock-queue-btn ${queueOpen ? 'is-open' : ''}`.trim()}
            onClick={() => setQueueOpen(!queueOpen)}
            aria-label="播放列表"
            aria-expanded={queueOpen}
          >
            <List size={19} />
          </button>
          <button type="button" className="dock-text-btn" onClick={openNowPlaying}>
            歌词
          </button>
          <button
            type="button"
            className="icon-btn"
            onClick={toggleMute}
            aria-label={volumeMuted ? '取消静音' : '静音'}
          >
            {volumeMuted ? <VolumeX size={18} /> : <Volume2 size={18} />}
          </button>
          <RangeSlider
            value={muted ? 0 : volume}
            min={0}
            max={1}
            step={0.01}
            onChange={setVolume}
            ariaLabel="音量"
            className="range--volume"
          />
        </div>

        <div className="player-dock__mobile-actions">
          <button
            type="button"
            className={`icon-btn dock-queue-btn ${queueOpen ? 'is-open' : ''}`.trim()}
            onClick={() => setQueueOpen(!queueOpen)}
            aria-label="播放列表"
            aria-expanded={queueOpen}
          >
            <List size={19} />
          </button>
          <button
            type="button"
            className={`dock-play ${isBuffering ? 'is-buffering' : ''}`.trim()}
            onClick={togglePlay}
            disabled={restricted}
            aria-label={active ? '暂停' : '播放'}
          >
            <span className="play-icon-stack">
              {isPlaying ? (
                <Pause size={18} fill="currentColor" />
              ) : (
                <Play size={18} fill="currentColor" className="dock-play__icon" />
              )}
              {isBuffering ? <Spinner size={18} className="play-icon-stack__spinner" /> : null}
            </span>
          </button>
          <button type="button" className="icon-btn" onClick={playNext} aria-label="下一首">
            <SkipForward size={20} fill="currentColor" />
          </button>
        </div>
      </div>
    </footer>
  );
}
