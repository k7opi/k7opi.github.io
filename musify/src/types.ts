export type Source = 'kuwo' | 'netease' | 'qq';

export type ChartType = 1 | 2 | 3 | 4;

export interface Song {
  musicrid: string;
  name: string;
  artist: string;
  album: string;
  pic: string;
  source: Source;
  mvid: string;
}

export interface SourceInfo {
  source: Source;
  label: string;
  supportsMv: boolean;
}

export interface ChartData {
  type: number;
  total: number;
  hasMore: boolean;
  list: Song[];
}

export interface SearchData {
  source: Source;
  keyword: string;
  page: number;
  pageSize: number;
  total: number;
  hasMore: boolean;
  list: Song[];
}

export interface PlayUrlData {
  source: Source;
  id: string;
  url: string;
  bitrate: number;
  format: string;
  isFragment: boolean;
  expireAt: number;
}

export interface LyricLine {
  time: number;
  text: string;
}

export interface LyricData {
  source: Source;
  id: string;
  format: string;
  count: number;
  lines: LyricLine[];
}

export interface MvData {
  source: Source;
  id: string;
  title: string;
  url: string;
  expireAt: number;
}

export interface MyListData {
  page: number;
  pageSize: number;
  total: number;
  hasMore: boolean;
  list: Song[];
}

export interface LoginResult {
  token: string;
  username: string;
}

export interface ApiEnvelope<T> {
  code: number;
  message: string;
  data: T;
}

export const CHART_TYPES: ChartType[] = [1, 2, 3, 4];

export const CHART_NAV_LABELS: Record<ChartType, string> = {
  1: '热歌榜',
  2: '飙升榜',
  3: '新歌榜',
  4: '抖音热歌',
};

export const FALLBACK_SOURCES: SourceInfo[] = [
  { source: 'kuwo', label: '酷我音乐', supportsMv: true },
  { source: 'netease', label: '网易云音乐', supportsMv: true },
  { source: 'qq', label: 'QQ音乐', supportsMv: true },
];

export const SUGGESTED_KEYWORDS = ['周杰伦', '林俊杰', '晴天', '陈奕迅', '邓紫棋', '薛之谦', '五月天', '稻香'];
