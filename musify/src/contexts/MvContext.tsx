import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { RefreshCw, X } from 'lucide-react';
import { ApiError, getErrorMessage, getMvUrl } from '../api/client';
import type { MvData, Song } from '../types';
import { secureMediaUrl, songKey } from '../utils/format';
import { Spinner } from '../components/Feedback';
import { usePlayer } from './PlayerContext';

interface MvContextValue {
  openMv: (song: Song) => void;
}

const MvContext = createContext<MvContextValue | null>(null);

interface MvState {
  status: 'loading' | 'ready' | 'error';
  data?: MvData;
  error?: string;
  code?: number | null;
}

function MvModal({ song, onClose }: { song: Song; onClose: () => void }) {
  const { isPlaying, isBuffering, togglePlay } = usePlayer();
  const [state, setState] = useState<MvState>({ status: 'loading' });
  const seqRef = useRef(0);
  const closeRef = useRef<HTMLButtonElement>(null);

  const load = useCallback(async () => {
    const seq = ++seqRef.current;
    setState({ status: 'loading' });
    try {
      const data = await getMvUrl({
        source: song.source,
        mvid: song.mvid,
        name: song.name,
        artist: song.artist,
      });
      if (seq !== seqRef.current) return;
      setState({ status: 'ready', data });
    } catch (error) {
      if (seq !== seqRef.current) return;
      setState({
        status: 'error',
        error: error instanceof ApiError ? error.message : getErrorMessage(error, 'MV 加载失败'),
        code: error instanceof ApiError ? error.code : null,
      });
    }
  }, [song]);

  useEffect(() => {
    void load();
    return () => {
      seqRef.current += 1;
    };
  }, [load]);

  useEffect(() => {
    if (isPlaying || isBuffering) togglePlay();
    // 仅在打开 MV 时暂停一次音乐，后续播放状态变化不再干预
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [onClose]);

  const retryable = state.status === 'error' && state.code !== 4030 && state.code !== 4004;

  return (
    <div
      className="mv-layer"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section className="mv-modal" role="dialog" aria-modal="true" aria-labelledby="mv-title">
        <header className="mv-modal__head">
          <h2 id="mv-title">{song.name}</h2>
          <button
            ref={closeRef}
            type="button"
            className="icon-btn"
            onClick={onClose}
            aria-label="关闭 MV"
          >
            <X size={18} />
          </button>
        </header>

        <div className="mv-modal__stage">
          {state.status === 'loading' ? (
            <div className="mv-modal__state" aria-busy="true">
              <Spinner size={22} />
            </div>
          ) : state.status === 'error' ? (
            <div className="mv-modal__state" role="alert">
              <p>{state.error || 'MV 加载失败'}</p>
              {retryable ? (
                <button type="button" className="btn btn--soft btn--sm" onClick={() => void load()}>
                  <RefreshCw size={14} aria-hidden="true" />
                  重试
                </button>
              ) : null}
            </div>
          ) : (
            <video
              key={state.data?.url}
              className="mv-modal__video"
              src={secureMediaUrl(state.data?.url || '')}
              controls
              autoPlay
              playsInline
              onError={() =>
                setState((prev) =>
                  prev.status === 'ready' ? { status: 'error', error: '视频加载失败', code: null } : prev,
                )
              }
            />
          )}
        </div>
      </section>
    </div>
  );
}

export function MvProvider({ children }: { children: ReactNode }) {
  const [mvSong, setMvSong] = useState<Song | null>(null);

  const openMv = useCallback((song: Song) => {
    if (!song.mvid) return;
    setMvSong(song);
  }, []);

  const closeMv = useCallback(() => setMvSong(null), []);

  const value = useMemo<MvContextValue>(() => ({ openMv }), [openMv]);

  return (
    <MvContext.Provider value={value}>
      {children}
      {mvSong ? <MvModal key={songKey(mvSong)} song={mvSong} onClose={closeMv} /> : null}
    </MvContext.Provider>
  );
}

export function useMv(): MvContextValue {
  const ctx = useContext(MvContext);
  if (!ctx) throw new Error('useMv must be used inside MvProvider');
  return ctx;
}
