import { useEffect, useMemo, useRef } from 'react';
import {
  ChevronDown,
  Film,
  Heart,
  MicVocal,
  Music2,
  Pause,
  Play,
  RefreshCw,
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
import { useMv } from '../contexts/MvContext';
import { useLyrics } from '../hooks/useLyrics';
import { formatTime, songKey } from '../utils/format';
import { Cover } from './Cover';
import { Spinner } from './Feedback';
import { RangeSlider, SeekSlider } from './Sliders';

export function NowPlaying() {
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
    setNowPlayingOpen,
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
  const { openMv } = useMv();
  const lyrics = useLyrics(song?.source, song?.musicrid);

  const closeRef = useRef<HTMLButtonElement>(null);
  const lyricsBoxRef = useRef<HTMLDivElement>(null);
  const pauseAutoScrollUntilRef = useRef(0);

  const close = () => setNowPlayingOpen(false);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeRef.current?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setNowPlayingOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [setNowPlayingOpen]);

  const activeIndex = useMemo(() => {
    const lines = lyrics.lines;
    if (lines.length === 0) return -1;
    let low = 0;
    let high = lines.length - 1;
    let answer = -1;
    const threshold = currentTime + 0.15;
    while (low <= high) {
      const mid = Math.floor((low + high) / 2);
      if (lines[mid].time <= threshold) {
        answer = mid;
        low = mid + 1;
      } else {
        high = mid - 1;
      }
    }
    return answer;
  }, [lyrics.lines, currentTime]);

  const activeTime = activeIndex >= 0 ? lyrics.lines[activeIndex].time : null;

  useEffect(() => {
    pauseAutoScrollUntilRef.current = 0;
    const box = lyricsBoxRef.current;
    if (box) box.scrollTo({ top: 0 });
  }, [songKey(song ?? { musicrid: '', source: '' })]);

  useEffect(() => {
    if (activeIndex < 0 || lyrics.status !== 'ready') return;
    if (Date.now() < pauseAutoScrollUntilRef.current) return;
    const box = lyricsBoxRef.current;
    if (!box) return;
    const activeLine = box.querySelector<HTMLElement>('.lyric-line.is-active');
    if (!activeLine) return;
    const top = activeLine.offsetTop - box.clientHeight / 2 + activeLine.offsetHeight / 2;
    box.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
  }, [activeIndex, lyrics.status, lyrics.key]);

  if (!song) return null;

  const liked = isFavorite(song);
  const busy = favoriteBusy.has(songKey(song));
  const restricted = isRestricted(song);
  const ModeIcon = playMode === 'shuffle' ? Shuffle : playMode === 'one' ? Repeat1 : Repeat;
  const volumeMuted = muted || volume === 0;

  return (
    <div className="now-playing-layer" role="presentation">
      <div className="now-playing__backdrop" onClick={close} aria-hidden="true" />

      <section
        className="now-playing"
        role="dialog"
        aria-modal="true"
        aria-labelledby="now-playing-title"
      >
        <header className="now-playing__head">
          <button
            ref={closeRef}
            type="button"
            className="icon-btn"
            onClick={close}
            aria-label="收起正在播放"
          >
            <ChevronDown size={20} />
          </button>
          <span className="now-playing__head-title">正在播放</span>
          <button
            type="button"
            className={`icon-btn ${liked ? 'is-liked' : ''}`.trim()}
            onClick={() => void toggleFavorite(song)}
            disabled={busy}
            aria-label={liked ? '取消收藏' : '收藏'}
            aria-pressed={liked}
          >
            {busy ? <Spinner size={16} /> : <Heart size={18} fill={liked ? 'currentColor' : 'none'} />}
          </button>
        </header>

        <div className="now-playing__body">
          <div className="now-playing__hero">
            <Cover
              src={song.pic}
              alt={song.album || song.name}
              className="now-playing__cover"
              eager
              iconSize={48}
            />
            <div className="now-playing__meta">
              <h2 id="now-playing-title">{song.name}</h2>
              <p className="now-playing__artist">{song.artist}</p>
              {song.mvid ? (
                <button type="button" className="now-playing__mv" onClick={() => openMv(song)}>
                  <Film size={14} aria-hidden="true" />
                  播放 MV
                </button>
              ) : null}
              {playError ? (
                <p className="now-playing__error" role="status">
                  {playError}
                </p>
              ) : null}
            </div>
          </div>

          <div className="now-playing__lyrics">
            <div className="lyrics__head">
              <span className="lyrics__title">
                <MicVocal size={15} aria-hidden="true" />
                歌词
              </span>
            </div>

            <div
              ref={lyricsBoxRef}
              className="lyrics__scroll"
              onWheel={() => {
                pauseAutoScrollUntilRef.current = Date.now() + 3500;
              }}
              onTouchMove={() => {
                pauseAutoScrollUntilRef.current = Date.now() + 3500;
              }}
            >
              {lyrics.status === 'loading' || lyrics.status === 'idle' ? (
                <div className="lyrics__skeleton" aria-label="正在加载歌词">
                  {[72, 54, 84, 46, 66, 58].map((width, index) => (
                    <span key={index} style={{ width: `${width}%` }} />
                  ))}
                </div>
              ) : lyrics.status === 'ready' ? (
                <div className="lyrics__list">
                  {lyrics.lines.map((line, index) => {
                    const isActive =
                      activeTime !== null && Math.abs(line.time - activeTime) < 0.001;
                    return (
                      <button
                        key={`${line.time}-${index}`}
                        type="button"
                        className={`lyric-line ${isActive ? 'is-active' : ''} ${
                          activeTime !== null && line.time < activeTime - 0.001 ? 'is-past' : ''
                        }`.trim()}
                        onClick={() => seek(line.time)}
                      >
                        {line.text || '···'}
                      </button>
                    );
                  })}
                </div>
              ) : lyrics.status === 'empty' ? (
                <div className="lyrics__state">
                  <Music2 size={22} aria-hidden="true" />
                  <p>{lyrics.message || '暂无歌词'}</p>
                </div>
              ) : (
                <div className="lyrics__state">
                  <p>{lyrics.message || '歌词加载失败'}</p>
                  <button type="button" className="btn btn--soft btn--sm" onClick={lyrics.retry}>
                    <RefreshCw size={14} aria-hidden="true" />
                    重试
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        <footer className="now-playing__controls">
          <SeekSlider
            value={currentTime}
            max={duration}
            onSeek={seek}
            disabled={duration <= 0}
            ariaLabel="播放进度"
            className="range--lg"
          />
          <div className="now-playing__times">
            <span>{formatTime(currentTime)}</span>
            <span>{duration > 0 ? formatTime(duration) : '--:--'}</span>
          </div>

          <div className="now-playing__buttons">
            <button
              type="button"
              className={`icon-btn np-mode ${playMode !== 'loop' ? 'is-on' : ''}`.trim()}
              onClick={cyclePlayMode}
              aria-label={`播放模式：${MODE_LABEL[playMode]}`}
            >
              <ModeIcon size={19} />
            </button>

            <button type="button" className="icon-btn np-skip" onClick={playPrev} aria-label="上一首">
              <SkipBack size={23} fill="currentColor" />
            </button>

            <button
              type="button"
              className={`np-play ${isBuffering ? 'is-buffering' : ''}`.trim()}
              onClick={togglePlay}
              disabled={restricted}
              aria-label={isBuffering || isPlaying ? '暂停' : '播放'}
            >
              <span className="play-icon-stack">
                {isPlaying ? (
                  <Pause size={23} fill="currentColor" />
                ) : (
                  <Play size={23} fill="currentColor" className="np-play__play-icon" />
                )}
                {isBuffering ? <Spinner size={22} className="play-icon-stack__spinner" /> : null}
              </span>
            </button>

            <button type="button" className="icon-btn np-skip" onClick={playNext} aria-label="下一首">
              <SkipForward size={23} fill="currentColor" />
            </button>

            <div className="np-volume">
              <button
                type="button"
                className="icon-btn"
                onClick={toggleMute}
                aria-label={volumeMuted ? '取消静音' : '静音'}
              >
                {volumeMuted ? <VolumeX size={19} /> : <Volume2 size={19} />}
              </button>
              <RangeSlider
                value={muted ? 0 : volume}
                min={0}
                max={1}
                step={0.01}
                onChange={setVolume}
                ariaLabel="音量"
                className="range--sm"
              />
            </div>
          </div>
        </footer>
      </section>
    </div>
  );
}
