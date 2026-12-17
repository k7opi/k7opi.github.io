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
import {
  ApiError,
  USERNAME_STORAGE_KEY,
  addToMyList,
  clearStoredSession,
  deleteFromMyList,
  getErrorMessage,
  getLoginStatus,
  getMyList,
  logoutRequest,
  readStoredToken,
  sessionEvents,
  setStoredToken,
} from '../api/client';
import type { LoginResult, Song } from '../types';
import { songKey } from '../utils/format';
import { useToast } from './ToastContext';

export interface AuthUser {
  username: string;
}

export type LibraryStatus = 'idle' | 'loading' | 'ready' | 'error';

interface LibraryCache {
  items: Song[];
  page: number;
  pageSize: number;
  hasMore: boolean;
  total: number;
}

interface AuthContextValue {
  user: AuthUser | null;
  authReady: boolean;
  loginOpen: boolean;
  openLogin: () => void;
  closeLogin: () => void;
  completeLogin: (result: LoginResult) => Promise<void>;
  logout: () => Promise<void>;
  library: Song[];
  libraryTotal: number;
  libraryHasMore: boolean;
  libraryStatus: LibraryStatus;
  libraryError: string | null;
  libraryLoadingMore: boolean;
  libraryLoadMoreError: string | null;
  refreshLibrary: () => Promise<void>;
  loadMoreLibrary: () => Promise<void>;
  toggleFavorite: (song: Song) => Promise<void>;
  isFavorite: (song: Pick<Song, 'musicrid' | 'source'>) => boolean;
  favoriteBusy: Set<string>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const LIBRARY_PAGE_SIZE = 100;

function readStoredUsername(): string | null {
  try {
    return localStorage.getItem(USERNAME_STORAGE_KEY);
  } catch {
    return null;
  }
}

function writeStoredUsername(username: string): void {
  try {
    localStorage.setItem(USERNAME_STORAGE_KEY, username);
  } catch {
    /* ignore */
  }
}

function readInitialUser(): AuthUser | null {
  const token = readStoredToken();
  const username = readStoredUsername();
  return token && username ? { username } : null;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const { pushToast } = useToast();
  const [user, setUser] = useState<AuthUser | null>(readInitialUser);
  const [authReady, setAuthReady] = useState(false);
  const [loginOpen, setLoginOpen] = useState(false);
  const [library, setLibrary] = useState<Song[]>([]);
  const [libraryTotal, setLibraryTotal] = useState(0);
  const [libraryHasMore, setLibraryHasMore] = useState(false);
  const [libraryStatus, setLibraryStatus] = useState<LibraryStatus>('idle');
  const [libraryError, setLibraryError] = useState<string | null>(null);
  const [libraryLoadingMore, setLibraryLoadingMore] = useState(false);
  const [libraryLoadMoreError, setLibraryLoadMoreError] = useState<string | null>(null);
  const [favoriteBusy, setFavoriteBusy] = useState<Set<string>>(new Set());

  const userRef = useRef<AuthUser | null>(user);
  const cacheRef = useRef<LibraryCache | null>(null);
  const busyRef = useRef<Set<string>>(new Set());
  const pendingFavoriteRef = useRef<Song | null>(null);
  const loadingMoreRef = useRef(false);
  /** 首屏/刷新请求版本号：变化后丢弃旧的刷新与加载更多结果 */
  const firstSeqRef = useRef(0);

  const setUserBoth = useCallback((next: AuthUser | null) => {
    userRef.current = next;
    setUser(next);
  }, []);

  const applyLibraryCache = useCallback((next: LibraryCache) => {
    cacheRef.current = next;
    setLibrary(next.items);
    setLibraryTotal(next.total);
    setLibraryHasMore(next.hasMore);
  }, []);

  const clearLibraryState = useCallback((status: LibraryStatus) => {
    cacheRef.current = null;
    firstSeqRef.current += 1;
    loadingMoreRef.current = false;
    setLibrary([]);
    setLibraryTotal(0);
    setLibraryHasMore(false);
    setLibraryError(null);
    setLibraryLoadMoreError(null);
    setLibraryLoadingMore(false);
    setLibraryStatus(status);
  }, []);

  /** 首次获取 / 点击刷新：从第一页重建内存缓存 */
  const rebuildLibrary = useCallback(async (): Promise<LibraryCache | null> => {
    const initialToken = readStoredToken();
    if (!initialToken) {
      clearLibraryState('ready');
      return null;
    }

    const seq = ++firstSeqRef.current;
    loadingMoreRef.current = false;
    setLibraryLoadingMore(false);
    setLibraryLoadMoreError(null);
    setLibraryError(null);
    setLibraryStatus('loading');

    try {
      const result = await getMyList(readStoredToken() ?? initialToken, 1, LIBRARY_PAGE_SIZE);
      if (seq !== firstSeqRef.current) return null;
      const items = Array.isArray(result.list) ? result.list : [];
      const pageSize = Number(result.pageSize) > 0 ? Number(result.pageSize) : LIBRARY_PAGE_SIZE;
      const next: LibraryCache = {
        items,
        page: Number(result.page) || 1,
        pageSize,
        hasMore: Boolean(result.hasMore),
        total: Number.isFinite(result.total) ? Number(result.total) : items.length,
      };
      applyLibraryCache(next);
      setLibraryStatus('ready');
      return next;
    } catch (error) {
      if (seq !== firstSeqRef.current) return null;
      setLibraryError(getErrorMessage(error, '歌单加载失败'));
      setLibraryStatus('error');
      return null;
    }
  }, [applyLibraryCache, clearLibraryState]);

  /** 加载更多：仅追加到内存缓存，不重建缓存；随机播放只使用当前已加载的 library */
  const loadMoreLibrary = useCallback(async (): Promise<void> => {
    const cache = cacheRef.current;
    const token = readStoredToken();
    if (!cache || !cache.hasMore || loadingMoreRef.current || !token) return;

    const seq = firstSeqRef.current;
    loadingMoreRef.current = true;
    setLibraryLoadingMore(true);
    setLibraryLoadMoreError(null);

    try {
      const result = await getMyList(
        readStoredToken() ?? token,
        cache.page + 1,
        cache.pageSize || LIBRARY_PAGE_SIZE,
      );
      if (seq !== firstSeqRef.current || cacheRef.current !== cache) return;

      const incoming = Array.isArray(result.list) ? result.list : [];
      const seen = new Set(cache.items.map((song) => songKey(song)));
      const merged = [...cache.items];
      for (const song of incoming) {
        const key = songKey(song);
        if (seen.has(key)) continue;
        seen.add(key);
        merged.push(song);
      }

      applyLibraryCache({
        items: merged,
        page: Number(result.page) || cache.page + 1,
        pageSize: Number(result.pageSize) > 0 ? Number(result.pageSize) : cache.pageSize,
        hasMore: incoming.length > 0 && Boolean(result.hasMore),
        total: Number.isFinite(result.total) ? Number(result.total) : cache.total,
      });
    } catch (error) {
      if (seq !== firstSeqRef.current) return;
      setLibraryLoadMoreError(getErrorMessage(error, '加载失败'));
    } finally {
      if (seq === firstSeqRef.current) {
        loadingMoreRef.current = false;
        setLibraryLoadingMore(false);
      }
    }
  }, [applyLibraryCache]);

  /** 本地更新缓存：收藏成功或服务器返回已存在 */
  const addSongToCache = useCallback(
    (song: Song, isNew: boolean) => {
      const cache = cacheRef.current;
      const key = songKey(song);

      if (!cache) {
        applyLibraryCache({
          items: [song],
          page: 1,
          pageSize: LIBRARY_PAGE_SIZE,
          hasMore: false,
          total: 1,
        });
        setLibraryStatus('ready');
        setLibraryError(null);
        return;
      }

      const exists = cache.items.some((item) => songKey(item) === key);
      applyLibraryCache({
        ...cache,
        items: exists ? cache.items : [song, ...cache.items],
        total: isNew && !exists ? cache.total + 1 : cache.total,
      });
      setLibraryStatus('ready');
      setLibraryError(null);
    },
    [applyLibraryCache],
  );

  const removeSongFromCache = useCallback(
    (song: Pick<Song, 'musicrid' | 'source'>) => {
      const cache = cacheRef.current;
      if (!cache) return;
      const key = songKey(song);
      if (!cache.items.some((item) => songKey(item) === key)) return;
      applyLibraryCache({
        ...cache,
        items: cache.items.filter((item) => songKey(item) !== key),
        total: Math.max(0, cache.total - 1),
      });
    },
    [applyLibraryCache],
  );

  /* 初始化：校验本地凭证；首次获取歌单第一页并缓存 */
  useEffect(() => {
    let cancelled = false;
    const storedToken = readStoredToken();

    if (!storedToken) {
      setUserBoth(null);
      setLibraryStatus('ready');
      setAuthReady(true);
      return;
    }

    void (async () => {
      try {
        const result = await getLoginStatus(readStoredToken() ?? storedToken);
        if (cancelled) return;
        const username = result.username || readStoredUsername() || '用户';
        writeStoredUsername(username);
        setUserBoth({ username });
        setAuthReady(true);
        await rebuildLibrary();
      } catch (error) {
        if (cancelled) return;
        if (error instanceof ApiError && (error.code === 4011 || error.code === 4012)) {
          setUserBoth(null);
          clearLibraryState('ready');
        } else if (error instanceof ApiError && error.code === 4010) {
          // 未登录：保留本地凭证但清空界面登录态
          setUserBoth(null);
          clearLibraryState('ready');
        } else {
          const cachedName = readStoredUsername();
          if (cachedName) {
            setUserBoth({ username: cachedName });
            pushToast({ kind: 'warning', title: '登录状态校验失败' });
            await rebuildLibrary();
          } else {
            setUserBoth(null);
            setLibraryStatus('ready');
            pushToast({ kind: 'error', title: '登录状态校验失败' });
          }
        }
      } finally {
        if (!cancelled) setAuthReady(true);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [clearLibraryState, pushToast, rebuildLibrary, setUserBoth]);

  /* 凭证过期/无效广播：清空登录态与歌单缓存 */
  useEffect(() => {
    const handler = (event: Event) => {
      const detail = (event as CustomEvent<{ code: number; message: string }>).detail;
      setUserBoth(null);
      clearLibraryState('ready');
      setLoginOpen(false);
      pendingFavoriteRef.current = null;
      pushToast({
        kind: 'error',
        title: detail?.code === 4011 ? '登录已过期，请重新登录' : '登录状态已失效，请重新登录',
      });
    };

    sessionEvents.addEventListener('session-cleared', handler);
    return () => sessionEvents.removeEventListener('session-cleared', handler);
  }, [clearLibraryState, pushToast, setUserBoth]);

  const openLogin = useCallback(() => {
    setLoginOpen(true);
  }, []);

  const closeLogin = useCallback(() => {
    pendingFavoriteRef.current = null;
    setLoginOpen(false);
  }, []);

  const completeLogin = useCallback(
    async (result: LoginResult) => {
      setStoredToken(result.token);
      const username = result.username || '用户';
      writeStoredUsername(username);
      setUserBoth({ username });
      setLoginOpen(false);
      pushToast({ kind: 'success', title: '登录成功' });

      await rebuildLibrary();

      const pending = pendingFavoriteRef.current;
      pendingFavoriteRef.current = null;
      if (!pending) return;

      const activeToken = readStoredToken();
      if (!activeToken) return;

      try {
        await addToMyList(readStoredToken() ?? activeToken, pending);
        addSongToCache(pending, true);
        pushToast({ kind: 'success', title: `已收藏《${pending.name}》` });
      } catch (error) {
        if (error instanceof ApiError && error.code === 4090) {
          addSongToCache(pending, false);
          pushToast({ kind: 'info', title: `《${pending.name}》已在歌单中` });
        } else if (error instanceof ApiError && (error.code === 4011 || error.code === 4012)) {
          // 凭证失效由 API 层统一处理
        } else {
          pushToast({ kind: 'error', title: getErrorMessage(error, '收藏失败') });
        }
      }
    },
    [addSongToCache, pushToast, rebuildLibrary, setUserBoth],
  );

  const logout = useCallback(async () => {
    const activeToken = readStoredToken();
    if (activeToken) {
      try {
        await logoutRequest(activeToken);
      } catch {
        /* 登出接口失败不阻塞本地清理 */
      }
    }
    clearStoredSession();
    pendingFavoriteRef.current = null;
    setLoginOpen(false);
    setUserBoth(null);
    clearLibraryState('ready');
    pushToast({ kind: 'info', title: '已退出登录' });
  }, [clearLibraryState, pushToast, setUserBoth]);

  const toggleFavorite = useCallback(
    async (song: Song) => {
      const activeToken = readStoredToken();
      if (!userRef.current || !activeToken) {
        pendingFavoriteRef.current = song;
        setLoginOpen(true);
        return;
      }

      const key = songKey(song);
      if (busyRef.current.has(key)) return;
      busyRef.current.add(key);
      setFavoriteBusy(new Set(busyRef.current));

      const exists = cacheRef.current?.items.some((item) => songKey(item) === key) ?? false;

      try {
        if (exists) {
          await deleteFromMyList(readStoredToken() ?? activeToken, song);
          removeSongFromCache(song);
          pushToast({ kind: 'success', title: `已取消收藏《${song.name}》` });
        } else {
          await addToMyList(readStoredToken() ?? activeToken, song);
          addSongToCache(song, true);
          pushToast({ kind: 'success', title: `已收藏《${song.name}》` });
        }
      } catch (error) {
        if (error instanceof ApiError && error.code === 4090) {
          addSongToCache(song, false);
          pushToast({ kind: 'info', title: `《${song.name}》已在歌单中` });
        } else if (error instanceof ApiError && error.code === 4004) {
          removeSongFromCache(song);
          pushToast({ kind: 'info', title: `《${song.name}》不在歌单中` });
        } else if (error instanceof ApiError && error.code === 4010) {
          pendingFavoriteRef.current = song;
          setLoginOpen(true);
        } else {
          pushToast({
            kind: 'error',
            title: getErrorMessage(error, exists ? '取消收藏失败' : '收藏失败'),
          });
        }
      } finally {
        busyRef.current.delete(key);
        setFavoriteBusy(new Set(busyRef.current));
      }
    },
    [addSongToCache, pushToast, removeSongFromCache],
  );

  const refreshLibrary = useCallback(async () => {
    await rebuildLibrary();
  }, [rebuildLibrary]);

  const favoriteKeys = useMemo(() => new Set(library.map((song) => songKey(song))), [library]);

  const isFavorite = useCallback(
    (song: Pick<Song, 'musicrid' | 'source'>) => favoriteKeys.has(songKey(song)),
    [favoriteKeys],
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      authReady,
      loginOpen,
      openLogin,
      closeLogin,
      completeLogin,
      logout,
      library,
      libraryTotal,
      libraryHasMore,
      libraryStatus,
      libraryError,
      libraryLoadingMore,
      libraryLoadMoreError,
      refreshLibrary,
      loadMoreLibrary,
      toggleFavorite,
      isFavorite,
      favoriteBusy,
    }),
    [
      user,
      authReady,
      loginOpen,
      openLogin,
      closeLogin,
      completeLogin,
      logout,
      library,
      libraryTotal,
      libraryHasMore,
      libraryStatus,
      libraryError,
      libraryLoadingMore,
      libraryLoadMoreError,
      refreshLibrary,
      loadMoreLibrary,
      toggleFavorite,
      isFavorite,
      favoriteBusy,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
