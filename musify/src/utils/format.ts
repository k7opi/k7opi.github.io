export function songKey(song: Pick<{ musicrid: string; source: string }, 'musicrid' | 'source'>): string {
  return `${song.source}:${song.musicrid}`;
}

export function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '00:00';
  const total = Math.floor(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  if (mins >= 60) {
    const hours = Math.floor(mins / 60);
    return `${hours}:${String(mins % 60).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatTotal(total: number): string {
  if (!Number.isFinite(total) || total <= 0) return '0';
  if (total >= 10000) {
    const value = total / 10000;
    return `${value >= 10 ? Math.round(value) : value.toFixed(1)} 万`;
  }
  return String(total);
}

/** 线上页面为 HTTPS 时，把第三方 CDN 的 http 资源升级为 https，避免混合内容被浏览器拦截。 */
export function secureMediaUrl(url: string): string {
  if (!url) return '';
  if (
    typeof window !== 'undefined' &&
    window.location.protocol === 'https:' &&
    url.startsWith('http://')
  ) {
    return `https://${url.slice('http://'.length)}`;
  }
  return url;
}

export function isHttpUrl(url: string): boolean {
  return /^http:\/\//i.test(url);
}

export function truncate(text: string, max: number): string {
  if (text.length <= max) return text;
  return `${text.slice(0, max - 1)}…`;
}

export function parseWaitSeconds(message: string): number {
  const match = message.match(/(\d+)\s*秒/);
  if (!match) return 0;
  const value = Number(match[1]);
  return Number.isFinite(value) ? value : 0;
}
