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
import { ApiError, getChart, getErrorMessage, getSources } from '../api/client';
import {
  CHART_TYPES,
  FALLBACK_SOURCES,
  type ChartData,
  type ChartType,
  type Song,
  type Source,
  type SourceInfo,
} from '../types';
import { songKey } from '../utils/format';

export type LoadStatus = 'idle' | 'loading' | 'ready' | 'error';

export interface ChartEntry {
  status: LoadStatus;
  data: ChartData | null;
  error: { code: number; message: string } | null;
}

export interface Album {
  id: string;
  name: string;
  artist: string;
  pic: string;
  songs: Song[];
  sourceList: Source[];
}

interface CatalogContextValue {
  sources: SourceInfo[];
  charts: Record<ChartType, ChartEntry>;
  retryChart: (type: ChartType) => void;
  albums: Album[];
  albumsStatus: 'loading' | 'ready' | 'error';
  albumsLoading: boolean;
  getAlbum: (id: string) => Album | undefined;
}

const CatalogContext = createContext<CatalogContextValue | null>(null);

function createInitialCharts(): Record<ChartType, ChartEntry> {
  return {
    1: { status: 'idle', data: null, error: null },
    2: { status: 'idle', data: null, error: null },
    3: { status: 'idle', data: null, error: null },
    4: { status: 'idle', data: null, error: null },
  };
}

const EMPTY_CHART: ChartData = { type: 0, total: 0, hasMore: false, list: [] };
const ALBUM_CHART_ORDER: ChartType[] = [1, 3, 4, 2];

function buildAlbums(charts: Record<ChartType, ChartEntry>): Album[] {
  const map = new Map<string, Album & { order: number }>();
  let order = 0;

  for (const type of ALBUM_CHART_ORDER) {
    const entry = charts[type];
    if (entry.status !== 'ready' || !entry.data) continue;

    for (const song of entry.data.list) {
      const albumName = (song.album || '').trim();
      if (!albumName) continue;

      const artist = (song.artist || '未知歌手').trim();
      const id = JSON.stringify([artist, albumName]);
      const existing = map.get(id);

      if (existing) {
        if (!existing.songs.some((item) => songKey(item) === songKey(song))) {
          existing.songs.push(song);
          if (!existing.sourceList.includes(song.source)) {
            existing.sourceList.push(song.source);
          }
          if (!existing.pic && song.pic) existing.pic = song.pic;
        }
        continue;
      }

      map.set(id, {
        id,
        name: albumName,
        artist,
        pic: song.pic || '',
        songs: [song],
        sourceList: [song.source],
        order: order++,
      });
    }
  }

  return Array.from(map.values())
    .sort((a, b) => b.songs.length - a.songs.length || a.order - b.order)
    .map((item) => ({
      id: item.id,
      name: item.name,
      artist: item.artist,
      pic: item.pic,
      songs: item.songs,
      sourceList: item.sourceList,
    }));
}

export function CatalogProvider({ children }: { children: ReactNode }) {
  const [sources, setSources] = useState<SourceInfo[]>(FALLBACK_SOURCES);
  const [charts, setCharts] = useState<Record<ChartType, ChartEntry>>(createInitialCharts);
  const chartsRef = useRef(charts);
  const inFlightRef = useRef<Set<ChartType>>(new Set());

  const updateChart = useCallback((type: ChartType, entry: ChartEntry) => {
    chartsRef.current = { ...chartsRef.current, [type]: entry };
    setCharts(chartsRef.current);
  }, []);

  const loadChart = useCallback(
    async (type: ChartType, force: boolean) => {
      if (!force) {
        const current = chartsRef.current[type];
        if (current.status === 'loading' || current.status === 'ready') return;
      }
      if (inFlightRef.current.has(type)) return;

      inFlightRef.current.add(type);
      updateChart(type, { status: 'loading', data: null, error: null });

      try {
        const data = await getChart(type);
        const list = Array.isArray(data.list) ? data.list : [];
        updateChart(type, {
          status: 'ready',
          data: { ...data, list },
          error: null,
        });
      } catch (error) {
        if (error instanceof ApiError && error.code === 4004) {
          updateChart(type, { status: 'ready', data: { ...EMPTY_CHART, type }, error: null });
        } else {
          updateChart(type, {
            status: 'error',
            data: null,
            error: {
              code: error instanceof ApiError ? error.code : 5000,
              message: getErrorMessage(error, '加载失败'),
            },
          });
        }
      } finally {
        inFlightRef.current.delete(type);
      }
    },
    [updateChart],
  );

  const retryChart = useCallback(
    (type: ChartType) => {
      void loadChart(type, true);
    },
    [loadChart],
  );

  useEffect(() => {
    let alive = true;
    void (async () => {
      try {
        const result = await getSources();
        if (alive && Array.isArray(result.list) && result.list.length > 0) {
          setSources(result.list);
        }
      } catch {
        // 保留内置音源列表，不阻塞播放
      }
    })();

    CHART_TYPES.forEach((type) => {
      void loadChart(type, false);
    });

    return () => {
      alive = false;
    };
  }, [loadChart]);

  const albums = useMemo(() => buildAlbums(charts), [charts]);

  const albumsStatus = useMemo<'loading' | 'ready' | 'error'>(() => {
    const entries = CHART_TYPES.map((type) => charts[type]);
    if (entries.some((entry) => entry.status === 'ready')) return 'ready';
    if (entries.some((entry) => entry.status === 'loading' || entry.status === 'idle')) {
      return 'loading';
    }
    return 'error';
  }, [charts]);

  const albumsLoading = useMemo(
    () =>
      CHART_TYPES.some(
        (type) => charts[type].status === 'loading' || charts[type].status === 'idle',
      ),
    [charts],
  );

  const albumMap = useMemo(() => new Map(albums.map((album) => [album.id, album])), [albums]);

  const getAlbum = useCallback((id: string) => albumMap.get(id), [albumMap]);

  const value = useMemo<CatalogContextValue>(
    () => ({
      sources,
      charts,
      retryChart,
      albums,
      albumsStatus,
      albumsLoading,
      getAlbum,
    }),
    [sources, charts, retryChart, albums, albumsStatus, albumsLoading, getAlbum],
  );

  return <CatalogContext.Provider value={value}>{children}</CatalogContext.Provider>;
}

export function useCatalog(): CatalogContextValue {
  const ctx = useContext(CatalogContext);
  if (!ctx) throw new Error('useCatalog must be used inside CatalogProvider');
  return ctx;
}
