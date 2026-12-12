import type { IncomingMessage, ServerResponse } from 'node:http';
import { Readable } from 'node:stream';

interface ReqLike extends IncomingMessage {
  query?: Record<string, string | string[] | undefined>;
}

const ALLOWED_AUDIO_HOST_REGEX =
  /(^|\.)(mp3quran\.net|quranicaudio\.com|qurancdn\.com|quran\.com|everyayah\.com|islamway\.net|islamic\.network)$/i;

function isAllowedOrigin(origin: string | undefined, host: string | undefined): boolean {
  if (!origin) return true;
  const normalized = origin.toLowerCase();
  if (
    normalized === 'https://nouralqran.vercel.app' ||
    normalized === 'capacitor://localhost' ||
    normalized === 'http://localhost' ||
    normalized === 'https://localhost' ||
    normalized.startsWith('http://localhost:') ||
    normalized.startsWith('http://127.0.0.1:')
  ) {
    return true;
  }
  const appUrl = (process.env.APP_URL || '').trim().toLowerCase().replace(/\/+$/, '');
  if (appUrl && normalized === appUrl) return true;
  if (host) {
    const cleanHost = host.toLowerCase();
    if (normalized === `https://${cleanHost}` || normalized === `http://${cleanHost}`) {
      return true;
    }
  }
  return false;
}

function isSafeAudioUrl(raw: string): URL | null {
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'https:') return null;
    if (parsed.port && parsed.port !== '443') return null;
    const host = parsed.hostname.toLowerCase();
    if (!host || /^\d+\.\d+\.\d+\.\d+$/.test(host) || host.includes(':')) return null;
    if (!ALLOWED_AUDIO_HOST_REGEX.test(host)) return null;
    return parsed;
  } catch {
    return null;
  }
}

function extractQueryParam(req: ReqLike, name: string): string {
  const direct = req.query?.[name];
  if (typeof direct === 'string') return direct.trim();
  if (Array.isArray(direct) && typeof direct[0] === 'string') return direct[0].trim();
  if (req.url) {
    try {
      const parsed = new URL(req.url, 'https://localhost');
      return (parsed.searchParams.get(name) || '').trim();
    } catch {
      return '';
    }
  }
  return '';
}

function sendJsonError(res: ServerResponse, statusCode: number, error: string): void {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify({ error }));
}

export default async function handler(req: ReqLike, res: ServerResponse): Promise<void> {
  const originHeader = req.headers.origin;
  const origin = Array.isArray(originHeader) ? originHeader[0] : originHeader;
  const hostHeader = req.headers.host;
  const host = Array.isArray(hostHeader) ? hostHeader[0] : hostHeader;

  if (origin && isAllowedOrigin(origin, host)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  }

  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }

  if (req.method !== 'GET') {
    sendJsonError(res, 405, 'Method not allowed');
    return;
  }

  const rawUrl = extractQueryParam(req, 'url');
  const rawName = extractQueryParam(req, 'filename') || 'nour-surah.mp3';
  const targetUrl = isSafeAudioUrl(rawUrl);
  if (!targetUrl) {
    sendJsonError(res, 400, 'Invalid or unsupported audio URL');
    return;
  }

  const safeUtf8Name = (rawName.replace(/[\\/:*?"<>|\r\n\x00-\x1f]/g, '_').trim() || 'nour-surah.mp3').replace(
    /(?<!\.mp3)$/i,
    '.mp3'
  );
  const asciiFallback =
    safeUtf8Name
      .replace(/[^\x20-\x7e]/g, '')
      .replace(/["\\]/g, '')
      .trim() || 'nour-surah.mp3';

  try {
    const upstream = await fetch(targetUrl.toString(), {
      headers: { Accept: 'audio/mpeg,audio/*,*/*;q=0.8' },
      redirect: 'follow',
    });
    if (!upstream.ok || !upstream.body) {
      sendJsonError(res, 502, 'Upstream audio fetch failed');
      return;
    }
    if (upstream.url && !isSafeAudioUrl(upstream.url)) {
      sendJsonError(res, 403, 'Blocked unsafe redirect host');
      return;
    }

    const contentType = upstream.headers.get('content-type') || 'audio/mpeg';
    const contentLength = upstream.headers.get('content-length');
    res.statusCode = 200;
    res.setHeader('Content-Type', contentType.startsWith('audio/') ? contentType : 'audio/mpeg');
    if (contentLength && /^\d+$/.test(contentLength)) {
      res.setHeader('Content-Length', contentLength);
    }
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${asciiFallback}"; filename*=UTF-8''${encodeURIComponent(safeUtf8Name)}`
    );
    res.setHeader('Cache-Control', 'no-store');

    const nodeStream = Readable.fromWeb(upstream.body as unknown as import('stream/web').ReadableStream);
    nodeStream.on('error', () => {
      if (!res.headersSent) sendJsonError(res, 502, 'Unable to stream audio file');
      else res.destroy();
    });
    nodeStream.pipe(res);
  } catch {
    if (!res.headersSent) {
      sendJsonError(res, 502, 'Unable to download audio file');
    }
  }
}
