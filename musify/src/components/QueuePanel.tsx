import { useEffect, useRef } from 'react';
import { ListMusic, X } from 'lucide-react';
import { usePlayer } from '../contexts/PlayerContext';
import { songKey } from '../utils/format';
import { Cover } from './Cover';
import { Equalizer } from './Equalizer';
import { EmptyState } from './Feedback';

export function QueuePanel() {
  const {
    queue,
    currentIndex,
    isPlaying,
    isBuffering,
    setQueueOpen,
    playQueueIndex,
    removeFromQueue,
    clearQueue,
  } = usePlayer();
  const closeRef = useRef<HTMLButtonElement>(null);

  const close = () => setQueueOpen(false);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeRef.current?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setQueueOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [setQueueOpen]);

  return (
    <div
      className="queue-layer"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) close();
      }}
    >
      <section className="queue-panel" role="dialog" aria-modal="true" aria-labelledby="queue-title">
        <header className="queue-panel__head">
          <div className="queue-panel__title">
            <h2 id="queue-title">播放列表</h2>
            <span>{queue.length} 首</span>
          </div>
          <div className="queue-panel__actions">
            <button
              type="button"
              className="queue-clear"
              onClick={clearQueue}
              disabled={queue.length === 0}
            >
              清空
            </button>
            <button
              ref={closeRef}
              type="button"
              className="icon-btn"
              onClick={close}
              aria-label="关闭播放列表"
            >
              <X size={18} />
            </button>
          </div>
        </header>

        <div className="queue-panel__body">
          {queue.length === 0 ? (
            <EmptyState compact icon={<ListMusic size={22} />} title="播放列表为空" />
          ) : (
            <ol className="queue-list">
              {queue.map((song, index) => {
                const current = index === currentIndex;
                const active = current && (isPlaying || isBuffering);
                return (
                  <li key={songKey(song)} className={`queue-item ${current ? 'is-current' : ''}`.trim()}>
                    <button
                      type="button"
                      className="queue-item__main"
                      onClick={() => playQueueIndex(index)}
                      aria-label={
                        current
                          ? active
                            ? '暂停当前歌曲'
                            : '继续播放当前歌曲'
                          : `播放 ${song.name}`
                      }
                    >
                      <span className="queue-item__index" aria-hidden="true">
                        {current ? <Equalizer active={active} /> : index + 1}
                      </span>
                      <Cover
                        src={song.pic}
                        alt={song.album || song.name}
                        className="queue-item__cover"
                        iconSize={14}
                      />
                      <span className="queue-item__info">
                        <span className="queue-item__title">{song.name}</span>
                        <span className="queue-item__artist">{song.artist}</span>
                      </span>
                    </button>
                    <button
                      type="button"
                      className="icon-btn queue-item__remove"
                      onClick={() => removeFromQueue(index)}
                      aria-label={`移除 ${song.name}`}
                    >
                      <X size={15} />
                    </button>
                  </li>
                );
              })}
            </ol>
          )}
        </div>
      </section>
    </div>
  );
}
