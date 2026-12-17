import type {
  ApiEnvelope,
  ChartData,
  ChartType,
  LoginResult,
  LyricData,
  MvData,
  MyListData,
  PlayUrlData,
  SearchData,
  Song,
  Source,
  SourceInfo,
} from '../types';

const DEFAULT_API_BASE = 'https://musicplayer-261259-9-1300751866.sh.run.tcloudbase.com';

const configuredBase = (import.meta.env.VITE_API_BASE_URL || '').trim();

/**
 * 开发环境使用相对路径，由 Vite 同源代理转发到线上服务（同时绕开验证码响应头的 CORS 限制）；
 * 生产构建默认直连线上服务，可通过 VITE_API_BASE_URL 指向自建反向代理。
 * 注意：空字符串也必须视为“未配置”，否则复制 .env.example 后会误请求同源 /api。
 */
export const API_BASE = (
  configuredBase || (import.meta.env.DEV ? '' : DEFAULT_API_BASE)
).replace(/\/+$/, '');

export const TOKEN_STORAGE_KEY = 'musify.auth.token';
export const USERNAME_STORAGE_KEY = 'musify.auth.username';
export const LAST_SOURCE_STORAGE_KEY = 'musify.lastSource';

export class ApiError extends Error {
  code: number;
  data: unknown;
  status: number;

  constructor(code: number, message: string, data: unknown = null, status = 200) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
    this.data = data;
    this.status = status;
  }
}

export const sessionEvents = new EventTarget();

export function emitSessionCleared(detail: { code: number; message: string }): void {
  sessionEvents.dispatchEvent(new CustomEvent('session-cleared', { detail }));
}

export function readStoredToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token: string): void {
  try {
    localStorage.setItem(TOKEN_STORAGE_KEY, token);
  } catch {
    /* 隐私模式或存储受限时忽略，仅保留内存态 */
  }
}

export function clearStoredSession(): void {
  try {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
    localStorage.removeItem(USERNAME_STORAGE_KEY);
  } catch {
    /* ignore */
  }
}

interface RequestOptions {
  method?: 'GET' | 'POST';
  body?: Record<string, unknown>;
  /** 携带登录凭证的接口：遇到 4011 / 4012 时清除本地凭证并广播。 */
  auth?: boolean;
  /** 检查响应 data.token 并覆盖本地凭证（滑动续期）。 */
  renew?: boolean;
  timeoutMs?: number;
  headers?: Record<string, string>;
  cache?: RequestCache;
}

interface TimedResponse {
  response: Response;
  controller: AbortController;
}

async function timedFetch(url: string, init: RequestInit, timeoutMs: number): Promise<TimedResponse> {
  const controller = new AbortController();
  let timedOut = false;
  const timer = globalThis.setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  try {
    const response = await fetch(url, { ...init, signal: controller.signal });
    globalThis.clearTimeout(timer);
    return { response, controller };
  } catch (error) {
    globalThis.clearTimeout(timer);
    if (timedOut) {
      throw new ApiError(5000, '请求超时，请稍后重试', null, 0);
    }
    if ((error as Error)?.name === 'AbortError') {
      throw error;
    }
    throw new ApiError(5000, '网络连接失败', null, 0);
  }
}

function buildQuery(params: Record<string, string | number | undefined | null>): string {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value === undefined || value === null || value === '') return;
    search.set(key, String(value));
  });
  const text = search.toString();
  return text ? `?${text}` : '';
}

/**
 * 按契约解析响应信封：业务结果一律先看响应体 code，HTTP 非 200 或非 JSON 响应做兜底。
 */
async function readEnvelope<T>(response: Response): Promise<ApiEnvelope<T>> {
  const text = await response.text();
  let payload: ApiEnvelope<T> | null = null;
  try {
    payload = text ? (JSON.parse(text) as ApiEnvelope<T>) : null;
  } catch {
    payload = null;
  }

  if (!payload || typeof payload !== 'object' || typeof payload.code !== 'number') {
    if (response.status === 404) {
      throw new ApiError(4004, '内容不存在', null, response.status);
    }
    throw new ApiError(5000, '服务异常，请稍后重试', null, response.status);
  }

  if (payload.code !== 0) {
    throw new ApiError(
      payload.code,
      payload.message || '请求失败',
      payload.data ?? null,
      response.status,
    );
  }

  return payload;
}

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { method = 'GET', body, auth = false, renew = false, timeoutMs = 20000 } = options;
  const init: RequestInit = {
    method,
    headers: {
      Accept: 'application/json',
      ...(body ? { 'Content-Type': 'application/json' } : {}),
      ...options.headers,
    },
    body: body ? JSON.stringify(body) : undefined,
    cache: options.cache ?? 'no-store',
  };

  let response: Response;
  try {
    const timed = await timedFetch(`${API_BASE}${path}`, init, timeoutMs);
    response = timed.response;
  } catch (error) {
    if (auth && error instanceof ApiError) {
      throw error;
    }
    throw error;
  }

  try {
    const envelope = await readEnvelope<T>(response);
    // 滑动续期：仅在成功响应 data 中带 token 时覆盖旧值；未携带时保持原凭证不变。
    if (renew && envelope.data && typeof envelope.data === 'object') {
      const renewed = (envelope.data as { token?: unknown }).token;
      if (typeof renewed === 'string' && renewed.length > 0) {
        setStoredToken(renewed);
      }
    }
    return envelope.data;
  } catch (error) {
    if (
      auth &&
      error instanceof ApiError &&
      (error.code === 4011 || error.code === 4012)
    ) {
      clearStoredSession();
      emitSessionCleared({ code: error.code, message: error.message });
    }
    throw error;
  }
}

export function getErrorMessage(error: unknown, fallback = '操作失败'): string {
  if (error instanceof ApiError) return error.message || fallback;
  if (error instanceof Error && error.message) return error.message;
  return fallback;
}

export function getErrorCode(error: unknown): number | null {
  return error instanceof ApiError ? error.code : null;
}

export function getErrorField(error: unknown): string | null {
  if (!(error instanceof ApiError)) return null;
  const data = error.data as { field?: unknown } | null;
  return data && typeof data.field === 'string' ? data.field : null;
}

/* ------------------------------- 音乐接口 ------------------------------- */

export async function getSources(): Promise<{ list: SourceInfo[] }> {
  return request<{ list: SourceInfo[] }>('/api/music/sources', { timeoutMs: 15000 });
}

export async function searchMusic(params: {
  source: Source;
  keyword: string;
  page: number;
}): Promise<SearchData> {
  const query = buildQuery({
    source: params.source,
    keyword: params.keyword.trim(),
    page: Math.max(1, params.page),
  });
  // 搜索在 QQ 源可能触发上游频控重试，给足超时时间
  return request<SearchData>(`/api/music/search${query}`, { timeoutMs: 30000 });
}

export async function getChart(type: ChartType): Promise<ChartData> {
  return request<ChartData>(`/api/music/chart${buildQuery({ type })}`, { timeoutMs: 20000 });
}

export async function getPlayUrl(source: Source, id: string): Promise<PlayUrlData> {
  return request<PlayUrlData>(
    `/api/music/url${buildQuery({ source, id })}`,
    { timeoutMs: 20000 },
  );
}

export async function getLyric(source: Source, id: string): Promise<LyricData> {
  return request<LyricData>(
    `/api/music/lyric${buildQuery({ source, id })}`,
    { timeoutMs: 20000 },
  );
}

export async function getMvUrl(params: {
  source: Source;
  mvid: string;
  name?: string;
  artist?: string;
}): Promise<MvData> {
  const query = buildQuery({
    source: params.source,
    id: params.mvid,
    name: params.name,
    artist: params.artist,
  });
  return request<MvData>(`/api/music/mv${query}`, { timeoutMs: 20000 });
}

/* ------------------------------- 账号接口 ------------------------------- */

export async function getCaptchaToken(): Promise<{ token: string }> {
  return request<{ token: string }>('/users/captoken', {
    method: 'POST',
    body: {},
    timeoutMs: 20000,
  });
}

/**
 * 拉取 SVG 验证码。响应不是 JSON 信封，必须先判断 Content-Type。
 * 响应头 X-Captcha-Token 与签发 token 一同作为登录所用验证码 token。
 */
export async function fetchCaptchaImage(
  issuedToken: string,
  signal?: AbortSignal,
): Promise<{ imageUrl: string; token: string }> {
  const url = `${API_BASE}/users/captcha${buildQuery({
    token: issuedToken,
    timer: Date.now(),
  })}`;

  let response: Response;
  try {
    response = await fetch(url, {
      method: 'GET',
      headers: { Accept: 'image/svg+xml,image/*' },
      cache: 'no-store',
      signal,
    });
  } catch (error) {
    if ((error as Error)?.name === 'AbortError') throw error;
    throw new ApiError(5000, '验证码加载失败', null, 0);
  }

  const contentType = (response.headers.get('content-type') || '').toLowerCase();
  if (!contentType.includes('image')) {
    // Content-Type 非图片时，服务端实际返回的是 JSON 信封
    const envelope = await readEnvelope<null>(response);
    throw new ApiError(5000, envelope.message || '验证码加载失败', null, response.status);
  }

  // 跨域场景若服务端未暴露该响应头，读取结果为空，此时回退到 captoken 返回的 token
  let headerToken: string | null = null;
  try {
    headerToken = response.headers.get('x-captcha-token');
  } catch {
    headerToken = null;
  }

  const blob = await response.blob();
  return {
    imageUrl: URL.createObjectURL(blob),
    token: headerToken || issuedToken,
  };
}

export async function loginPost(params: {
  username: string;
  password: string;
  captcha: string;
  token: string;
}): Promise<LoginResult> {
  return request<LoginResult>('/users/loginpost', {
    method: 'POST',
    body: {
      username: params.username.trim(),
      password: params.password,
      captcha: params.captcha.trim(),
      token: params.token,
    },
    timeoutMs: 20000,
  });
}

export async function getMailCode(mail: string): Promise<{ mail: string; expireAt: number }> {
  return request<{ mail: string; expireAt: number }>('/users/getMailCode', {
    method: 'POST',
    body: { mail },
    timeoutMs: 20000,
  });
}

export async function registerPost(params: {
  username: string;
  password: string;
  mail: string;
  code: string;
}): Promise<{ username: string }> {
  return request<{ username: string }>('/users/registerpost', {
    method: 'POST',
    body: {
      username: params.username.trim(),
      password: params.password,
      mail: params.mail.trim(),
      code: params.code.trim(),
    },
    timeoutMs: 20000,
  });
}

export async function getLoginStatus(token: string): Promise<{ username: string }> {
  return request<{ username: string }>('/users/loginstatus', {
    method: 'POST',
    body: { token },
    auth: true,
    renew: true,
    timeoutMs: 15000,
  });
}

export async function logoutRequest(token: string): Promise<null> {
  // 登出后由调用方无条件清除本地状态；这里不触发全局“登录失效”广播，避免重复提示
  return request<null>('/users/logout', {
    method: 'POST',
    body: { token },
    auth: false,
    renew: false,
    timeoutMs: 15000,
  });
}

/* ------------------------------- 歌单接口 ------------------------------- */

export async function getMyList(
  token: string,
  page = 1,
  pageSize = 50,
): Promise<MyListData> {
  return request<MyListData>('/users/mylist', {
    method: 'POST',
    body: { token, page, pageSize },
    auth: true,
    renew: true,
    timeoutMs: 20000,
  });
}

export async function addToMyList(
  token: string,
  song: Song,
): Promise<{ musicrid: string; source: Source }> {
  return request<{ musicrid: string; source: Source }>('/users/addlist', {
    method: 'POST',
    body: {
      token,
      musicrid: song.musicrid,
      name: song.name,
      artist: song.artist,
      album: song.album ?? '',
      pic: song.pic ?? '',
      source: song.source,
      mvid: song.mvid ?? '',
    },
    auth: true,
    renew: true,
    timeoutMs: 15000,
  });
}

export async function deleteFromMyList(
  token: string,
  song: Pick<Song, 'musicrid' | 'source'>,
): Promise<{ musicrid: string }> {
  return request<{ musicrid: string }>('/users/delete', {
    method: 'POST',
    body: {
      token,
      musicrid: song.musicrid,
      source: song.source,
    },
    auth: true,
    renew: true,
    timeoutMs: 15000,
  });
}
