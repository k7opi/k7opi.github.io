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
import { ApiError, getErrorMessage, getPlayUrl } from '../api/client';
import type { PlayUrlData, Song } from '../types';
import { isHttpUrl, secureMediaUrl, songKey } from '../utils/format';
import { useToast } from './ToastContext';

export type PlayMode = 'loop' | 'shuffle' | 'one';

interface CachedPlayUrl {
  data: PlayUrlData;
  expiresAt: number;
}

interface PlayerContextValue {
  queue: Song[];
  currentSong: Song | null;
  currentIndex: number;
  isPlaying: boolean;
  isBuffering: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  muted: boolean;
  playMode: PlayMode;
  playError: string | null;
  nowPlayingOpen: boolean;
  queueOpen: boolean;
  restrictedKeys: Set<string>;
  setNowPlayingOpen: (open: boolean) => void;
  setQueueOpen: (open: boolean) => void;
  play: (song: Song) => void;
  playQueue: (songs: Song[], startIndex?: number, options?: { shuffle?: boolean }) => void;
  playQueueIndex: (index: number) => void;
  removeFromQueue: (index: number) => void;
  clearQueue: () => void;
  togglePlay: () => void;
  playNext: () => void;
  playPrev: () => void;
  seek: (seconds: number) => void;
  setVolume: (volume: number) => void;
  toggleMute: () => void;
  cyclePlayMode: () => void;
  isCurrent: (song: Pick<Song, 'musicrid' | 'source'>) => boolean;
  isSongPlaying: (song: Pick<Song, 'musicrid' | 'source'>) => boolean;
  isRestricted: (song: Pick<Song, 'musicrid' | 'source'>) => boolean;
}

const PlayerContext = createContext<PlayerContextValue | null>(null);

const VOLUME_STORAGE_KEY = 'musify.player.volume';
const MUTED_STORAGE_KEY = 'musify.player.muted';
const MODE_STORAGE_KEY = 'musify.player.mode';
const MODE_ORDER: PlayMode[] = ['loop', 'shuffle', 'one'];

const MODE_LABEL: Record<PlayMode, string> = {
  loop: '列表循环',
  shuffle: '随机播放',
  one: '单曲循环',
};

function readStoredVolume(): number {
  try {
    const raw = localStorage.getItem(VOLUME_STORAGE_KEY);
    if (raw === null) return 0.8;
    const value = Number(raw);
    if (!Number.isFinite(value)) return 0.8;
    return Math.min(1, Math.max(0, value));
  } catch {
    return 0.8;
  }
}

function readStoredMuted(): boolean {
  try {
    return localStorage.getItem(MUTED_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

function readStoredMode(): PlayMode {
  try {
    const raw = localStorage.getItem(MODE_STORAGE_KEY);
    if (raw === 'loop' || raw === 'shuffle' || raw === 'one') return raw;
  } catch {
    /* ignore */
  }
  return 'loop';
}

function dedupeSongs(songs: Song[]): Song[] {
  const seen = new Set<string>();
  const result: Song[] = [];
  for (const song of songs) {
    const key = songKey(song);
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(song);
  }
  return result;
}

export function PlayerProvider({ children }: { children: ReactNode }) {
  const { pushToast } = useToast();
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const urlCacheRef = useRef<Map<string, CachedPlayUrl>>(new Map());
  const fragmentNotifiedRef = useRef<Set<string>>(new Set());

  const [queue, setQueue] = useState<Song[]>([]);
  const [currentSong, setCurrentSong] = useState<Song | null>(null);
  const [currentIndex, setCurrentIndex] = useState(-1);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isBuffering, setIsBuffering] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolumeState] = useState(readStoredVolume);
  const [muted, setMutedState] = useState(readStoredMuted);
  const [playMode, setPlayMode] = useState<PlayMode>(readStoredMode);
  const [playError, setPlayError] = useState<string | null>(null);
  const [nowPlayingOpen, setNowPlayingOpen] = useState(false);
  const [queueOpen, setQueueOpen] = useState(false);
  const [restrictedKeys, setRestrictedKeys] = useState<Set<string>>(new Set());

  const queueRef = useRef<Song[]>([]);
  const indexRef = useRef(-1);
  const currentSongRef = useRef<Song | null>(null);
  const isPlayingRef = useRef(false);
  const isBufferingRef = useRef(false);
  const playErrorRef = useRef<string | null>(null);
  const modeRef = useRef<PlayMode>(playMode);
  const volumeRef = useRef(volume);
  const mutedRef = useRef(muted);
  const restrictedRef = useRef<Set<string>>(new Set());
  const seqRef = useRef(0);
  const hasPlayedRef = useRef(false);
  const runtimeRetryRef = useRef(false);

  const applyQueue = useCallback((next: Song[]) => {
    queueRef.current = next;
    setQueue(next);
  }, []);

  const applyIndex = useCallback((next: number) => {
    indexRef.current = next;
    setCurrentIndex(next);
  }, []);

  const applyCurrentSong = useCallback((next: Song | null) => {
    currentSongRef.current = next;
    setCurrentSong(next);
  }, []);

  const applyPlaying = useCallback((next: boolean) => {
    isPlayingRef.current = next;
    setIsPlaying(next);
  }, []);

  const applyBuffering = useCallback((next: boolean) => {
    isBufferingRef.current = next;
    setIsBuffering(next);
  }, []);

  const applyPlayError = useCallback((next: string | null) => {
    playErrorRef.current = next;
    setPlayError(next);
  }, []);

  const applyCurrentTime = useCallback((next: number) => {
    setCurrentTime(Number.isFinite(next) && next >= 0 ? next : 0);
  }, []);

  const applyDuration = useCallback((next: number) => {
    setDuration(Number.isFinite(next) && next > 0 ? next : 0);
  }, []);

  const markRestricted = useCallback((song: Pick<Song, 'musicrid' | 'source'>) => {
    const next = new Set(restrictedRef.current);
    next.add(songKey(song));
    restrictedRef.current = next;
    setRestrictedKeys(next);
  }, []);

  const fetchPlayUrl = useCallback(async (song: Song, force: boolean): Promise<PlayUrlData> => {
    const key = songKey(song);
    const cached = urlCacheRef.current.get(key);
    const now = Date.now();
    // 播放直链只缓存在内存；提前于保守过期时间失效，失败时由调用方强制刷新
    if (!force && cached && now < cached.expiresAt) {
      return cached.data;
    }

    const data = await getPlayUrl(song.source, song.musicrid);
    if (!data || !data.url) {
      throw new ApiError(4004, '播放地址获取失败', null);
    }

    const hasExpire = Number.isFinite(data.expireAt) && data.expireAt > now + 16000;
    const expiresAt = hasExpire
      ? Math.min(data.expireAt - 15000, now + 9 * 60 * 1000)
      : now + 8 * 60 * 1000;

    urlCacheRef.current.set(key, { data, expiresAt });
    return data;
  }, []);

  const beginPlayback = useCallback(
    async (song: Song, data: PlayUrlData, seq: number) => {
      const audio = audioRef.current;
      if (!audio) throw new Error('播放失败');

      hasPlayedRef.current = false;
      runtimeRetryRef.current = false;

      audio.src = secureMediaUrl(data.url);
      audio.load();

      if (data.isFragment && !fragmentNotifiedRef.current.has(songKey(song))) {
        fragmentNotifiedRef.current.add(songKey(song));
        pushToast({ kind: 'info', title: `《${song.name}》仅提供试听片段` });
      }

      await audio.play();
      if (seq !== seqRef.current) return;
      applyBuffering(false);
      applyPlayError(null);
    },
    [applyBuffering, applyPlayError, pushToast],
  );

  const startSong = useCallback(
    async (song: Song, index: number) => {
      const audio = audioRef.current;
      if (!audio) return;

      const seq = ++seqRef.current;
      const key = songKey(song);
      applyCurrentSong(song);
      applyIndex(index);
      applyCurrentTime(0);
      applyDuration(0);
      applyPlayError(null);
      applyPlaying(false);
      applyBuffering(true);
      hasPlayedRef.current = false;
      runtimeRetryRef.current = false;

      audio.pause();

      if (restrictedRef.current.has(key)) {
        applyBuffering(false);
        applyPlayError('版权受限');
        return;
      }

      const handleKnownError = (error: ApiError) => {
        applyBuffering(false);
        applyPlaying(false);
        if (error.code === 4030) {
          markRestricted(song);
          applyPlayError(`《${song.name}》${error.message || '版权受限'}`);
        } else {
          applyPlayError(error.message || '播放失败，请稍后重试');
        }
      };

      let data: PlayUrlData;
      try {
        data = await fetchPlayUrl(song, false);
      } catch (error) {
        if (seq !== seqRef.current) return;
        if (error instanceof ApiError) {
          handleKnownError(error);
        } else {
          applyBuffering(false);
          applyPlayError(getErrorMessage(error, '播放地址获取失败'));
        }
        return;
      }

      if (seq !== seqRef.current) return;

      try {
        await beginPlayback(song, data, seq);
      } catch (firstError) {
        if (seq !== seqRef.current) return;
        const firstName = (firstError as DOMException)?.name;

        if (firstName === 'AbortError') {
          applyBuffering(false);
          applyPlaying(false);
          return;
        }

        if (firstName === 'NotAllowedError') {
          applyBuffering(false);
          applyPlaying(false);
          applyPlayError('点击播放按钮继续播放');
          return;
        }

        // 直链可能已提前失效或 CDN 临时拒绝：强制刷新播放地址并仅重试一次
        try {
          applyBuffering(true);
          const fresh = await fetchPlayUrl(song, true);
          if (seq !== seqRef.current) return;
          await beginPlayback(song, fresh, seq);
        } catch (secondError) {
          if (seq !== seqRef.current) return;
          applyBuffering(false);
          applyPlaying(false);

          if (secondError instanceof ApiError) {
            handleKnownError(secondError);
            return;
          }

          const secondName = (secondError as DOMException)?.name;
          if (secondName === 'AbortError') return;
          if (secondName === 'NotAllowedError') {
            applyPlayError('点击播放按钮继续播放');
            return;
          }

          const mixedHint =
            typeof window !== 'undefined' &&
            window.location.protocol === 'https:' &&
            isHttpUrl(data.url);
          applyPlayError(mixedHint ? '音频地址不可用，请稍后重试' : '播放失败，请稍后重试');
        }
      }
    },
    [
      applyBuffering,
      applyCurrentSong,
      applyCurrentTime,
      applyDuration,
      applyIndex,
      applyPlayError,
      applyPlaying,
      beginPlayback,
      fetchPlayUrl,
      markRestricted,
    ],
  );

  const selectNextIndex = useCallback((direction: 1 | -1, from: number): number => {
    const list = queueRef.current;
    const total = list.length;
    if (total === 0) return -1;

    if (modeRef.current === 'shuffle' && total > 1) {
      const candidates: number[] = [];
      for (let i = 0; i < total; i += 1) {
        if (i === from) continue;
        if (!restrictedRef.current.has(songKey(list[i]))) candidates.push(i);
      }
      if (candidates.length === 0) {
        const current = list[from];
        return current && !restrictedRef.current.has(songKey(current)) ? from : -1;
      }
      return candidates[Math.floor(Math.random() * candidates.length)];
    }

    for (let step = 1; step <= total; step += 1) {
      const next = (((from + direction * step) % total) + total) % total;
      if (!restrictedRef.current.has(songKey(list[next]))) return next;
    }
    return -1;
  }, []);

  const goToIndex = useCallback(
    (index: number) => {
      const song = queueRef.current[index];
      if (!song) return;
      applyIndex(index);
      void startSong(song, index);
    },
    [applyIndex, startSong],
  );

  const playNext = useCallback(
    (auto = false) => {
      const list = queueRef.current;
      const current = currentSongRef.current;
      if (list.length === 0 || !current) return;
      const audio = audioRef.current;

      // 单曲循环仅在自然播完时重播当前曲目；手动点下一首仍正常切歌
      if (auto && modeRef.current === 'one' && audio) {
        audio.currentTime = 0;
        applyCurrentTime(0);
        hasPlayedRef.current = true;
        const seq = seqRef.current;
        audio.play().catch(() => {
          if (seq === seqRef.current) {
            void startSong(current, indexRef.current);
          }
        });
        return;
      }

      const nextIndex = selectNextIndex(1, indexRef.current);
      if (nextIndex < 0) {
        applyPlaying(false);
        applyBuffering(false);
        pushToast({ kind: 'info', title: '没有可播放的歌曲' });
        return;
      }
      goToIndex(nextIndex);
    },
    [applyBuffering, applyCurrentTime, applyPlaying, goToIndex, pushToast, selectNextIndex, startSong],
  );

  const seek = useCallback(
    (seconds: number) => {
      const audio = audioRef.current;
      if (!audio || !currentSongRef.current) return;
      const actualDuration =
        Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : 0;
      const max = actualDuration || Number.MAX_SAFE_INTEGER;
      const target = Math.min(Math.max(seconds, 0), max);
      try {
        audio.currentTime = target;
      } catch {
        /* 元数据未就绪时忽略，待可播放后再次拖动即可 */
      }
      applyCurrentTime(target);
    },
    [applyCurrentTime],
  );

  const playPrev = useCallback(() => {
    const list = queueRef.current;
    const current = currentSongRef.current;
    if (list.length === 0 || !current) return;

    const prevIndex = selectNextIndex(-1, indexRef.current);
    if (prevIndex < 0) {
      pushToast({ kind: 'info', title: '没有可播放的歌曲' });
      return;
    }
    if (prevIndex === indexRef.current) {
      seek(0);
      return;
    }
    goToIndex(prevIndex);
  }, [goToIndex, pushToast, seek, selectNextIndex]);

  const togglePlay = useCallback(() => {
    const song = currentSongRef.current;
    const audio = audioRef.current;
    if (!song || !audio) return;

    if (isPlayingRef.current || isBufferingRef.current) {
      // 取消可能仍在进行的载入/播放，保持当前歌曲选中
      seqRef.current += 1;
      audio.pause();
      applyPlaying(false);
      applyBuffering(false);
      return;
    }

    if (playErrorRef.current || !hasPlayedRef.current || !audio.src) {
      void startSong(song, indexRef.current);
      return;
    }

    if (audio.ended || (Number.isFinite(audio.duration) && audio.duration > 0 && audio.currentTime >= audio.duration - 0.05)) {
      audio.currentTime = 0;
      applyCurrentTime(0);
    }

    const seq = seqRef.current;
    applyBuffering(true);
    applyPlayError(null);
    audio
      .play()
      .then(() => {
        if (seq !== seqRef.current) return;
        applyPlaying(true);
        applyBuffering(false);
      })
      .catch((error: unknown) => {
        if (seq !== seqRef.current) return;
        applyBuffering(false);
        if ((error as DOMException)?.name === 'NotAllowedError') {
          applyPlaying(false);
          applyPlayError('点击播放按钮继续播放');
          return;
        }
        // 若媒体元素已产生 error，由 onError 统一刷新直链；否则重新加载
        if (audio.error) return;
        applyPlaying(false);
        void startSong(song, indexRef.current);
      });
  }, [applyBuffering, applyCurrentTime, applyPlayError, applyPlaying, startSong]);

  const stopPlayback = useCallback(() => {
    seqRef.current += 1;
    const audio = audioRef.current;
    if (audio) {
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
    }
    hasPlayedRef.current = false;
    runtimeRetryRef.current = false;
    applyQueue([]);
    applyIndex(-1);
    applyCurrentSong(null);
    applyCurrentTime(0);
    applyDuration(0);
    applyPlayError(null);
    applyPlaying(false);
    applyBuffering(false);
    setQueueOpen(false);
    setNowPlayingOpen(false);
  }, [
    applyBuffering,
    applyCurrentSong,
    applyCurrentTime,
    applyDuration,
    applyIndex,
    applyPlayError,
    applyPlaying,
    applyQueue,
  ]);

  /** 单击歌曲：插入到当前播放歌曲之后并立即播放；不整体替换队列 */
  const play = useCallback(
    (song: Song) => {
      const key = songKey(song);
      const current = currentSongRef.current;

      if (current && songKey(current) === key) {
        togglePlay();
        return;
      }
      if (restrictedRef.current.has(key)) return;

      const currentQueue = queueRef.current;
      if (!current || currentQueue.length === 0) {
        applyQueue([song]);
        applyIndex(0);
        void startSong(song, 0);
        return;
      }

      const currentKey = songKey(current);
      const cleaned = currentQueue.filter((item) => songKey(item) !== key);
      let currentPos = cleaned.findIndex((item) => songKey(item) === currentKey);
      if (currentPos < 0) {
        cleaned.unshift(current);
        currentPos = 0;
      }

      const nextQueue = [
        ...cleaned.slice(0, currentPos + 1),
        song,
        ...cleaned.slice(currentPos + 1),
      ];
      const nextIndex = currentPos + 1;
      applyQueue(nextQueue);
      applyIndex(nextIndex);
      void startSong(song, nextIndex);
    },
    [applyIndex, applyQueue, startSong, togglePlay],
  );

  /** 播放全部 / 随机播放：整体刷新播放列表 */
  const playQueue = useCallback(
    (songs: Song[], startIndex = 0, options?: { shuffle?: boolean }) => {
      if (!songs || songs.length === 0) return;
      if (options?.shuffle) {
        modeRef.current = 'shuffle';
        setPlayMode('shuffle');
      }

      const unique = dedupeSongs(songs);
      const available = unique.filter((song) => !restrictedRef.current.has(songKey(song)));
      if (available.length === 0) {
        pushToast({ kind: 'info', title: '没有可播放的歌曲' });
        return;
      }

      const safeIndex = Math.min(Math.max(startIndex, 0), songs.length - 1);
      const requested = songs[safeIndex];
      let targetIndex = available.findIndex((song) => songKey(song) === songKey(requested));
      if (targetIndex < 0) {
        targetIndex = available.findIndex((song) => songKey(song) === songKey(songs[0]));
      }
      const startAt = targetIndex >= 0 ? targetIndex : 0;
      applyQueue(available);
      applyIndex(startAt);
      void startSong(available[startAt], startAt);
    },
    [applyIndex, applyQueue, pushToast, startSong],
  );

  const playQueueIndex = useCallback(
    (index: number) => {
      const list = queueRef.current;
      const song = list[index];
      if (!song) return;
      if (index === indexRef.current) {
        togglePlay();
        return;
      }
      if (restrictedRef.current.has(songKey(song))) return;
      applyIndex(index);
      void startSong(song, index);
    },
    [applyIndex, startSong, togglePlay],
  );

  const removeFromQueue = useCallback(
    (index: number) => {
      const list = queueRef.current;
      if (index < 0 || index >= list.length) return;

      const nextQueue = list.filter((_, itemIndex) => itemIndex !== index);
      if (nextQueue.length === 0) {
        stopPlayback();
        return;
      }

      const currentPos = indexRef.current;
      if (index !== currentPos) {
        applyQueue(nextQueue);
        applyIndex(index < currentPos ? currentPos - 1 : currentPos);
        return;
      }

      const nextIndex = index >= nextQueue.length ? 0 : index;
      applyQueue(nextQueue);
      applyIndex(nextIndex);
      void startSong(nextQueue[nextIndex], nextIndex);
    },
    [applyIndex, applyQueue, startSong, stopPlayback],
  );

  const clearQueue = useCallback(() => {
    stopPlayback();
  }, [stopPlayback]);

  const setVolume = useCallback((nextVolume: number) => {
    const clamped = Math.min(1, Math.max(0, nextVolume));
    volumeRef.current = clamped;
    setVolumeState(clamped);
    if (clamped > 0) {
      mutedRef.current = false;
      setMutedState(false);
    }
  }, []);

  const toggleMute = useCallback(() => {
    const next = !mutedRef.current;
    mutedRef.current = next;
    setMutedState(next);
  }, []);

  const cyclePlayMode = useCallback(() => {
    const current = modeRef.current;
    const next = MODE_ORDER[(MODE_ORDER.indexOf(current) + 1) % MODE_ORDER.length];
    modeRef.current = next;
    setPlayMode(next);
  }, []);

  /* ----------------------------- 音频元素事件 ----------------------------- */

  const handlePlaying = useCallback(() => {
    hasPlayedRef.current = true;
    runtimeRetryRef.current = false;
    applyPlaying(true);
    applyBuffering(false);
    applyPlayError(null);
  }, [applyBuffering, applyPlayError, applyPlaying]);

  const handlePause = useCallback(() => {
    applyPlaying(false);
  }, [applyPlaying]);

  const handleWaiting = useCallback(() => {
    if (isPlayingRef.current || isBufferingRef.current) {
      applyBuffering(true);
    }
  }, [applyBuffering]);

  const handleTimeUpdate = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    applyCurrentTime(audio.currentTime);
  }, [applyCurrentTime]);

  const handleDurationChange = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    applyDuration(audio.duration);
  }, [applyDuration]);

  /* 播放过程中（已成功出过声）媒体出错：强制刷新一次直链并续播 */
  const handleAudioError = useCallback(() => {
    if (!hasPlayedRef.current) return;
    const song = currentSongRef.current;
    const audio = audioRef.current;
    if (!song || !audio) return;

    if (runtimeRetryRef.current) {
      runtimeRetryRef.current = false;
      applyBuffering(false);
      applyPlaying(false);
      applyPlayError('播放中断，请稍后重试');
      return;
    }

    runtimeRetryRef.current = true;
    const seq = seqRef.current;
    const resumeAt = Number.isFinite(audio.currentTime) ? audio.currentTime : 0;
    applyBuffering(true);

    void (async () => {
      try {
        const fresh = await fetchPlayUrl(song, true);
        if (seq !== seqRef.current) return;
        const currentAudio = audioRef.current;
        if (!currentAudio) return;

        hasPlayedRef.current = false;
        currentAudio.src = secureMediaUrl(fresh.url);
        currentAudio.load();
        if (resumeAt > 0) {
          try {
            currentAudio.currentTime = resumeAt;
          } catch {
            /* 忽略：元数据就绪后再由浏览器决定起始位置 */
          }
        }
        await currentAudio.play();
      } catch (error) {
        if (seq !== seqRef.current) return;
        runtimeRetryRef.current = false;
        applyBuffering(false);
        applyPlaying(false);
        if (error instanceof ApiError && error.code === 4030) {
          markRestricted(song);
          applyPlayError(`《${song.name}》${error.message || '版权受限'}`);
        } else {
          applyPlayError(error instanceof ApiError ? error.message : '播放中断，请稍后重试');
        }
      }
    })();
  }, [
    applyBuffering,
    applyPlayError,
    applyPlaying,
    fetchPlayUrl,
    markRestricted,
  ]);

  /* 音量、静音同步到 audio 并持久化 */
  useEffect(() => {
    const audio = audioRef.current;
    if (audio) {
      audio.volume = volume;
      audio.muted = muted;
    }
    try {
      localStorage.setItem(VOLUME_STORAGE_KEY, String(volume));
      localStorage.setItem(MUTED_STORAGE_KEY, muted ? '1' : '0');
    } catch {
      /* ignore */
    }
  }, [volume, muted]);

  useEffect(() => {
    try {
      localStorage.setItem(MODE_STORAGE_KEY, playMode);
    } catch {
      /* ignore */
    }
  }, [playMode]);

  /* 组件卸载时停止音频 */
  useEffect(() => {
    const audio = audioRef.current;
    return () => {
      if (audio) {
        seqRef.current += 1;
        audio.pause();
        audio.removeAttribute('src');
      }
    };
  }, []);

  const isCurrent = useCallback(
    (song: Pick<Song, 'musicrid' | 'source'>) =>
      !!currentSongRef.current && songKey(currentSongRef.current) === songKey(song),
    [],
  );

  const isSongPlaying = useCallback(
    (song: Pick<Song, 'musicrid' | 'source'>) =>
      !!currentSongRef.current &&
      songKey(currentSongRef.current) === songKey(song) &&
      (isPlaying || isBuffering),
    [currentSong, isPlaying, isBuffering],
  );

  const isRestricted = useCallback(
    (song: Pick<Song, 'musicrid' | 'source'>) => restrictedKeys.has(songKey(song)),
    [restrictedKeys],
  );

  const value = useMemo<PlayerContextValue>(
    () => ({
      queue,
      currentSong,
      currentIndex,
      isPlaying,
      isBuffering,
      currentTime,
      duration,
      volume,
      muted,
      playMode,
      playError,
      nowPlayingOpen,
      queueOpen,
      restrictedKeys,
      setNowPlayingOpen,
      setQueueOpen,
      play,
      playQueue,
      playQueueIndex,
      removeFromQueue,
      clearQueue,
      togglePlay,
      playNext: () => playNext(false),
      playPrev,
      seek,
      setVolume,
      toggleMute,
      cyclePlayMode,
      isCurrent,
      isSongPlaying,
      isRestricted,
    }),
    [
      queue,
      currentSong,
      currentIndex,
      isPlaying,
      isBuffering,
      currentTime,
      duration,
      volume,
      muted,
      playMode,
      playError,
      nowPlayingOpen,
      queueOpen,
      restrictedKeys,
      setNowPlayingOpen,
      play,
      playQueue,
      playQueueIndex,
      removeFromQueue,
      clearQueue,
      togglePlay,
      playNext,
      playPrev,
      seek,
      setVolume,
      toggleMute,
      cyclePlayMode,
      isCurrent,
      isSongPlaying,
      isRestricted,
    ],
  );

  return (
    <PlayerContext.Provider value={value}>
      {children}
      <audio
        ref={audioRef}
        preload="metadata"
        onPlaying={handlePlaying}
        onPause={handlePause}
        onWaiting={handleWaiting}
        onTimeUpdate={handleTimeUpdate}
        onDurationChange={handleDurationChange}
        onLoadedMetadata={handleDurationChange}
        onEnded={() => playNext(true)}
        onError={handleAudioError}
      />
    </PlayerContext.Provider>
  );
}

export function usePlayer(): PlayerContextValue {
  const ctx = useContext(PlayerContext);
  if (!ctx) throw new Error('usePlayer must be used inside PlayerProvider');
  return ctx;
}

export { MODE_LABEL };
