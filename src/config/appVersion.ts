import { AppUpdateConfig } from '../types/nour';

export const CURRENT_APP_VERSION = '1.2.0';
export const CURRENT_BUILD_NUMBER = 3;
export const ADMIN_PANEL_VERSION = '2.0.0';

export function compareSemver(a: string, b: string): number {
  const parse = (v: string) =>
    v
      .trim()
      .replace(/^v/i, '')
      .split('.')
      .map((part) => {
        const match = part.match(/^\d+/);
        return match ? parseInt(match[0], 10) : 0;
      });

  const pa = parse(a);
  const pb = parse(b);
  const len = Math.max(pa.length, pb.length, 3);
  for (let i = 0; i < len; i++) {
    const va = pa[i] ?? 0;
    const vb = pb[i] ?? 0;
    if (va < vb) return -1;
    if (va > vb) return 1;
  }
  return 0;
}

export function isValidHttpsUpdateLink(rawUrl: string | undefined): boolean {
  const trimmed = (rawUrl || '').trim();
  return /^https:\/\/[^\s]+$/i.test(trimmed);
}

export function doesAppRequireUpdate(config: AppUpdateConfig | null | undefined): boolean {
  if (!config || !config.enabled || !config.forceUpdate) return false;
  // Never lock users onto a dead-end forced screen if no valid HTTPS update link is configured
  if (!isValidHttpsUpdateLink(config.updateUrl)) return false;
  if (Number.isFinite(config.minBuildNumber) && CURRENT_BUILD_NUMBER < config.minBuildNumber) {
    return true;
  }
  if (config.minVersion && compareSemver(CURRENT_APP_VERSION, config.minVersion) < 0) {
    return true;
  }
  return false;
}
