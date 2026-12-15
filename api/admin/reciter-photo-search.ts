import fs from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import path from 'node:path';
import {
  executeBatchGoogleReciterSearch,
  sanitizeReciterSearchItems,
  type ServerFirebaseConfig,
  verifyAdminCallerFromBearer,
} from '../_lib/googleReciterPhotoSearch.ts';

interface ReqLike extends IncomingMessage {
  query?: Record<string, string | string[] | undefined>;
  body?: unknown;
}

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

function sendJson(res: ServerResponse, statusCode: number, payload: unknown): void {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(payload));
}

function loadFirebaseConfig(): ServerFirebaseConfig | null {
  const envProject = (process.env.FIREBASE_PROJECT_ID || process.env.VITE_FIREBASE_PROJECT_ID || '').trim();
  const envApiKey = (process.env.FIREBASE_WEB_API_KEY || process.env.VITE_FIREBASE_API_KEY || '').trim();
  const envDbId = (process.env.FIREBASE_FIRESTORE_DATABASE_ID || '').trim();
  if (envProject && envApiKey && envDbId) {
    return { projectId: envProject, apiKey: envApiKey, firestoreDatabaseId: envDbId };
  }
  try {
    const cfgPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (!fs.existsSync(cfgPath)) return null;
    const parsed = JSON.parse(fs.readFileSync(cfgPath, 'utf-8')) as Partial<ServerFirebaseConfig>;
    if (parsed.projectId && parsed.apiKey && parsed.firestoreDatabaseId) {
      return {
        projectId: parsed.projectId,
        apiKey: parsed.apiKey,
        firestoreDatabaseId: parsed.firestoreDatabaseId,
      };
    }
  } catch {
    return null;
  }
  return null;
}

async function readJsonBody(req: ReqLike): Promise<Record<string, unknown>> {
  if (req.body && typeof req.body === 'object' && !Array.isArray(req.body)) {
    return req.body as Record<string, unknown>;
  }
  if (typeof req.body === 'string') {
    try {
      const parsed = JSON.parse(req.body);
      return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {};
    } catch {
      return {};
    }
  }
  const chunks: Buffer[] = [];
  let total = 0;
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk));
    total += buf.length;
    if (total > 32 * 1024) throw new Error('PAYLOAD_TOO_LARGE');
    chunks.push(buf);
  }
  const raw = Buffer.concat(chunks).toString('utf-8').trim();
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

export default async function handler(req: ReqLike, res: ServerResponse): Promise<void> {
  try {
    const originHeader = req.headers.origin;
    const origin = Array.isArray(originHeader) ? originHeader[0] : originHeader;
    const hostHeader = req.headers.host;
    const host = Array.isArray(hostHeader) ? hostHeader[0] : hostHeader;

    if (origin && isAllowedOrigin(origin, host)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Nour-Client-Id');
    }

    if (req.method === 'OPTIONS') {
      res.statusCode = 204;
      res.end();
      return;
    }

    if (req.method !== 'POST') {
      sendJson(res, 405, { error: 'Method not allowed' });
      return;
    }

    const rawAuth = Array.isArray(req.headers.authorization)
      ? req.headers.authorization[0]
      : req.headers.authorization;
    const firebaseCfg = loadFirebaseConfig();
    const authResult = await verifyAdminCallerFromBearer(rawAuth, firebaseCfg, 'reciters');
    if (!authResult.caller) {
      sendJson(res, authResult.status, { error: authResult.error || 'Unauthorized' });
      return;
    }

    let body: Record<string, unknown> = {};
    try {
      body = await readJsonBody(req);
    } catch {
      sendJson(res, 413, { error: 'Request payload too large' });
      return;
    }

    const mode = body.mode === 'batch' ? 'batch' : 'single';
    const maxItems = mode === 'batch' ? 6 : 1;
    const items = sanitizeReciterSearchItems(body.items, maxItems);
    if (items.length === 0) {
      sendJson(res, 400, { error: 'Missing valid reciter search items' });
      return;
    }

    const searchRes = await executeBatchGoogleReciterSearch(items);
    sendJson(res, 200, searchRes);
  } catch (err) {
    console.error('Admin reciter photo search error:', err instanceof Error ? err.message : 'Unknown');
    sendJson(res, 500, { error: 'Internal server error' });
  }
}
