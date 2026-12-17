import { useCallback, useEffect, useState } from 'react';
import { ApiError, getErrorMessage, getLyric } from '../api/client';
import type { LyricLine, Source } from '../types';

export type LyricsStatus = 'idle' | 'loading' | 'ready' | 'empty' | 'error';

export interface LyricsState {
  status: LyricsStatus;
  lines: LyricLine[];
  message: string;
}

const EMPTY_STATE: LyricsState = { status: 'idle', lines: [], message: '' };

/** 歌词在会话内按 source + id 缓存；成功/暂无歌词结果缓存，临时错误不缓存以便重试。 */
const lyricCache = new Map<string, LyricsState>();

export function useLyrics(source: Source | undefined, id: string | undefined) {
  const key = source && id ? `${source}:${id}` : '';
  const [nonce, setNonce] = useState(0);
  const [state, setState] = useState<LyricsState>(() => (key ? lyricCache.get(key) ?? { status: 'loading', lines: [], message: '' } : EMPTY_STATE));

  useEffect(() => {
    if (!source || !id) {
      setState(EMPTY_STATE);
      return;
    }

    const cacheKey = `${source}:${id}`;
    const cached = lyricCache.get(cacheKey);
    if (cached) {
      setState(cached);
      return;
    }

    let cancelled = false;
    setState({ status: 'loading', lines: [], message: '' });

    void (async () => {
      try {
        const data = await getLyric(source, id);
        if (cancelled) return;

        const lines: LyricLine[] = (Array.isArray(data.lines) ? data.lines : [])
          .filter((line) => line && typeof line.text === 'string' && Number.isFinite(Number(line.time)))
          .map((line) => ({ time: Number(line.time), text: line.text }))
          .sort((a, b) => a.time - b.time);

        const next: LyricsState =
          lines.length > 0
            ? { status: 'ready', lines, message: '' }
            : { status: 'empty', lines: [], message: '暂无歌词' };
        lyricCache.set(cacheKey, next);
        setState(next);
      } catch (error) {
        if (cancelled) return;
        if (error instanceof ApiError && error.code === 4004) {
          const next: LyricsState = {
            status: 'empty',
            lines: [],
            message: error.message || '暂无歌词',
          };
          lyricCache.set(cacheKey, next);
          setState(next);
        } else {
          setState({
            status: 'error',
            lines: [],
            message: getErrorMessage(error, '歌词加载失败，请稍后重试'),
          });
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [source, id, nonce]);

  const retry = useCallback(() => {
    if (key) lyricCache.delete(key);
    setNonce((value) => value + 1);
  }, [key]);

  return { ...state, retry, key };
}
