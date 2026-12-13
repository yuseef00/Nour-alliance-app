import fs from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import path from 'node:path';

interface ReqLike extends IncomingMessage {
  query?: Record<string, string | string[] | undefined>;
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

function hasFirebaseConfig(): boolean {
  const envProject = (process.env.FIREBASE_PROJECT_ID || process.env.VITE_FIREBASE_PROJECT_ID || '').trim();
  const envApiKey = (process.env.FIREBASE_WEB_API_KEY || process.env.VITE_FIREBASE_API_KEY || '').trim();
  const envDbId = (process.env.FIREBASE_FIRESTORE_DATABASE_ID || '').trim();
  if (envProject && envApiKey && envDbId) return true;

  try {
    const cfgPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (!fs.existsSync(cfgPath)) return false;
    const parsed = JSON.parse(fs.readFileSync(cfgPath, 'utf-8')) as {
      projectId?: string;
      apiKey?: string;
      firestoreDatabaseId?: string;
    };
    return Boolean(parsed.projectId && parsed.apiKey && parsed.firestoreDatabaseId);
  } catch {
    return false;
  }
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
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Nour-Client-Id');
  }

  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }

  const accountId = (process.env.CLOUDFLARE_ACCOUNT_ID || '').trim();
  const apiToken = (process.env.CLOUDFLARE_API_TOKEN || '').trim();
  const aiConfigured = Boolean(accountId && apiToken && /^[a-f0-9]{32}$/i.test(accountId));

  res.statusCode = 200;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(
    JSON.stringify({
      ok: true,
      provider: 'cloudflare-workers-ai',
      aiConfigured,
      adminCopilotConfigured: aiConfigured,
      hasAccountId: Boolean(accountId),
      hasApiToken: Boolean(apiToken),
      firebaseConfigured: hasFirebaseConfig(),
    })
  );
}
