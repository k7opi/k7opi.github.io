import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from 'react';
import { Search, SearchX, X } from 'lucide-react';
import { LAST_SOURCE_STORAGE_KEY, getErrorCode, getErrorMessage, searchMusic } from '../api/client';
import { EmptyState, ErrorState, Spinner } from '../components/Feedback';
import { SongRow } from '../components/SongRow';
import { SongRowsSkeleton } from '../components/Skeletons';
import { useCatalog } from '../contexts/CatalogContext';
import { buildSearchPath, navigate } from '../router';
import {
  SUGGESTED_KEYWORDS,
  type SearchData,
  type Song,
  type Source,
} from '../types';
import { formatTotal, parseWaitSeconds, songKey } from '../utils/format';

interface SearchPageProps {
  q: string;
  source: Source | null;
}

interface SearchState {
  status: 'idle' | 'loading' | 'success' | 'error';
  loadingMore: boolean;
  items: Song[];
  page: number;
  total: number;
  hasMore: boolean;
  error: string | null;
}

const IDLE_STATE: SearchState = {
  status: 'idle',
  loadingMore: false,
  items: [],
  page: 0,
  total: 0,
  hasMore: false,
  error: null,
};

function readLastSource(): Source {
  try {
    const raw = localStorage.getItem(LAST_SOURCE_STORAGE_KEY);
    if (raw === 'kuwo' || raw === 'netease' || raw === 'qq') return raw;
  } catch {
    /* ignore */
  }
  return 'kuwo';
}

function saveLastSource(source: Source): void {
  try {
    localStorage.setItem(LAST_SOURCE_STORAGE_KEY, source);
  } catch {
    /* ignore */
  }
}

function mergeSongs(base: Song[], incoming: Song[]): Song[] {
  const seen = new Set(base.map((song) => songKey(song)));
  const merged = [...base];
  for (const song of incoming) {
    const key = songKey(song);
    if (seen.has(key)) continue;
    seen.add(key);
    merged.push(song);
  }
  return merged;
}

export function SearchPage({ q, source }: SearchPageProps) {
  const { sources } = useCatalog();

  const initialSource = source ?? readLastSource();
  const [activeSource, setActiveSource] = useState<Source>(initialSource);
  const [keyword, setKeyword] = useState(q);
  const [state, setState] = useState<SearchState>(() =>
    q.trim() ? { ...IDLE_STATE, status: 'loading' } : IDLE_STATE,
  );
  const [cooldown, setCooldown] = useState(0);

  const requestSeqRef = useRef(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const effectiveSource = source ?? initialSource;
  const trimmedQuery = q.trim();
  const hasQuery = trimmedQuery.length > 0;

  const runSearch = useCallback(
    async (targetKeyword: string, targetSource: Source, page: number, append: boolean) => {
      const keywordText = targetKeyword.trim();
      if (!keywordText) return;

      const seq = ++requestSeqRef.current;
      if (append) {
        setState((prev) => ({ ...prev, loadingMore: true, error: null }));
      } else {
        setState({ ...IDLE_STATE, status: 'loading' });
      }

      try {
        const data: SearchData = await searchMusic({
          source: targetSource,
          keyword: keywordText,
          page,
        });
        if (seq !== requestSeqRef.current) return;

        const list = Array.isArray(data.list) ? data.list : [];
        const hasMore = list.length > 0 && Boolean(data.hasMore);

        setState((prev) => {
          if (!append) {
            return {
              status: 'success',
              loadingMore: false,
              items: list,
              page: Number(data.page) || page,
              total: Number(data.total) || list.length,
              hasMore,
              error: null,
            };
          }
          return {
            ...prev,
            status: 'success',
            loadingMore: false,
            items: mergeSongs(prev.items, list),
            page: Number(data.page) || page,
            total: Number(data.total) || prev.total,
            hasMore,
            error: null,
          };
        });
      } catch (error) {
        if (seq !== requestSeqRef.current) return;
        const code = getErrorCode(error) ?? 5000;
        const message = getErrorMessage(error, '搜索失败');
        if (code === 4029) {
          const wait = Math.max(parseWaitSeconds(message), 8);
          setCooldown(Math.min(wait, 300));
        }
        setState((prev) =>
          append
            ? { ...prev, loadingMore: false, error: message }
            : {
                ...prev,
                status: 'error',
                loadingMore: false,
                items: [],
                page: 0,
                total: 0,
                hasMore: false,
                error: message,
              },
        );
      }
    },
    [],
  );

  useEffect(() => {
    const nextSource = source ?? readLastSource();
    setActiveSource(nextSource);
    setKeyword(q);
    setCooldown(0);

    if (!q.trim()) {
      requestSeqRef.current += 1;
      setState(IDLE_STATE);
      return;
    }

    saveLastSource(nextSource);
    void runSearch(q, nextSource, 1, false);
    return () => {
      requestSeqRef.current += 1;
    };
  }, [q, source, runSearch]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setTimeout(() => setCooldown((value) => Math.max(0, value - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [cooldown]);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const text = keyword.trim();

    if (!text) {
      inputRef.current?.focus();
      if (hasQuery) navigate('/search');
      return;
    }
    if (cooldown > 0) return;

    saveLastSource(activeSource);

    if (text === trimmedQuery && activeSource === effectiveSource) {
      void runSearch(text, activeSource, 1, false);
      return;
    }
    navigate(buildSearchPath(text, activeSource));
  };

  const handleSelectSource = (next: Source) => {
    if (next === activeSource) return;
    saveLastSource(next);
    setActiveSource(next);
    if (hasQuery) {
      navigate(buildSearchPath(trimmedQuery, next));
    }
  };

  const handleKeywordClick = (word: string) => {
    if (cooldown > 0) return;
    setKeyword(word);
    saveLastSource(activeSource);
    navigate(buildSearchPath(word, activeSource));
  };

  const handleRetry = () => {
    if (cooldown > 0 || !hasQuery) return;
    const hasItems = state.items.length > 0;
    void runSearch(trimmedQuery, effectiveSource, hasItems ? state.page + 1 : 1, hasItems);
  };

  const handleLoadMore = () => {
    if (!hasQuery || state.loadingMore || cooldown > 0 || !state.hasMore) return;
    void runSearch(trimmedQuery, effectiveSource, state.page + 1, true);
  };

  const currentInfo = sources.find((item) => item.source === activeSource);
  const currentLabel = currentInfo?.label || '当前音源';
  const otherSources = sources.filter((item) => item.source !== activeSource);
  const retryDisabled = cooldown > 0;
  const retryLabel = cooldown > 0 ? `请 ${cooldown} 秒后重试` : '重试';

  return (
    <div className="search-page">
      <header className="search-head">
        {hasQuery ? (
          <div className="search-head__result">
            <h1 className="search-title">“{trimmedQuery}”的搜索结果</h1>
            {state.status === 'success' ? (
              <p className="search-meta">
                {currentLabel} · 约 {formatTotal(state.total)} 首
              </p>
            ) : null}
          </div>
        ) : (
          <h1 className="search-title">搜索</h1>
        )}

        <form className="search-form" role="search" onSubmit={handleSubmit}>
          <Search size={18} className="search-form__icon" aria-hidden="true" />
          <input
            ref={inputRef}
            type="search"
            className="search-form__input"
            value={keyword}
            onChange={(event) => setKeyword(event.target.value)}
            placeholder="搜索歌曲、歌手"
            aria-label="搜索歌曲、歌手"
            autoComplete="off"
            enterKeyHint="search"
          />
          {keyword ? (
            <button
              type="button"
              className="search-form__clear"
              onClick={() => {
                setKeyword('');
                inputRef.current?.focus();
              }}
              aria-label="清空"
            >
              <X size={15} />
            </button>
          ) : null}
          <button type="submit" className="btn btn--primary search-form__submit" disabled={cooldown > 0 && hasQuery}>
            搜索
          </button>
        </form>

        <div className="source-tabs" role="group" aria-label="音源">
          {sources.map((item) => (
            <button
              key={item.source}
              type="button"
              className={`source-tab ${activeSource === item.source ? 'is-active' : ''}`.trim()}
              onClick={() => handleSelectSource(item.source)}
              aria-pressed={activeSource === item.source}
            >
              {item.label}
            </button>
          ))}
        </div>
      </header>

      {!hasQuery ? (
        <section className="search-hot" aria-labelledby="search-hot-title">
          <h2 id="search-hot-title">热门搜索</h2>
          <div className="search-chips">
            {SUGGESTED_KEYWORDS.map((word) => (
              <button
                key={word}
                type="button"
                className="search-chip"
                onClick={() => handleKeywordClick(word)}
                disabled={cooldown > 0}
              >
                {word}
              </button>
            ))}
          </div>
        </section>
      ) : (
        <section className="search-results" aria-label="搜索结果">
          {state.status === 'loading' ? (
            <div className="result-panel" aria-busy="true">
              <SongRowsSkeleton count={8} />
            </div>
          ) : state.status === 'error' ? (
            <div className="result-panel result-panel--message">
              <ErrorState
                message={state.error || '搜索失败'}
                onRetry={handleRetry}
                retryLabel={retryLabel}
                retryDisabled={retryDisabled}
              />
            </div>
          ) : state.items.length === 0 ? (
            <div className="result-panel result-panel--message">
              <EmptyState
                icon={<SearchX size={24} />}
                title="没有找到相关歌曲"
                action={
                  otherSources.length > 0 ? (
                    <button
                      type="button"
                      className="btn btn--soft btn--sm"
                      onClick={() => handleSelectSource(otherSources[0].source)}
                    >
                      切换到{otherSources[0].label}
                    </button>
                  ) : undefined
                }
              />
            </div>
          ) : (
            <div className="result-panel">
              <div className="song-list-head" aria-hidden="true">
                <span>#</span>
                <span />
                <span>歌曲 / 歌手</span>
                <span>专辑</span>
                <span />
              </div>

              <div className="song-rows">
                {state.items.map((song, index) => (
                  <SongRow key={songKey(song)} song={song}  rank={index + 1} />
                ))}
              </div>

              {state.error ? (
                <div className="load-more-error" role="alert">
                  <span>{state.error}</span>
                  <button
                    type="button"
                    className="btn btn--soft btn--sm"
                    onClick={handleRetry}
                    disabled={retryDisabled}
                  >
                    {retryDisabled ? `请 ${cooldown} 秒后重试` : '重试'}
                  </button>
                </div>
              ) : null}

              <div className="load-more">
                {state.hasMore ? (
                  <button
                    type="button"
                    className="btn btn--soft load-more__btn"
                    onClick={handleLoadMore}
                    disabled={state.loadingMore || cooldown > 0}
                  >
                    {state.loadingMore ? (
                      <>
                        <Spinner size={15} />
                        加载中
                      </>
                    ) : cooldown > 0 ? (
                      `请 ${cooldown} 秒后重试`
                    ) : (
                      '加载更多'
                    )}
                  </button>
                ) : (
                  <p className="load-more__end">已显示全部</p>
                )}
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
