import { v4 as uuidv4 } from 'uuid';

/** Public pixel id used when META_PIXEL_ID / NEXT_PUBLIC_META_PIXEL_ID is unset. */
export const DEFAULT_META_PIXEL_ID = '760993850243315';

export const TRACKING_VALUE_MAX_LENGTH = 500;

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface ParsedUtm {
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
  utmTerm?: string;
  utmContent?: string;
  utmId?: string;
  gclid?: string;
  fbclid?: string;
  campaignId?: string;
  adsetId?: string;
  adId?: string;
}

const UTM_MERGE_KEYS = [
  'utmSource',
  'utmMedium',
  'utmCampaign',
  'utmTerm',
  'utmContent',
  'utmId',
  'gclid',
  'fbclid',
] as const;

/**
 * Trim, drop the fragment from the first '#', and cap length.
 * "123#wycena" becomes "123".
 */
export function sanitizeTrackingValue(
  value: string | null | undefined
): string | undefined {
  if (value == null) return undefined;
  const hashAt = value.indexOf('#');
  const withoutFragment = hashAt === -1 ? value : value.slice(0, hashAt);
  const trimmed = withoutFragment.trim();
  if (!trimmed) return undefined;
  return trimmed.slice(0, TRACKING_VALUE_MAX_LENGTH);
}

/** Meta campaign/adset/ad ids are stored only when the whole value is digits. */
export function numericId(value: string | null | undefined): string | undefined {
  if (!value) return undefined;
  return /^[0-9]+$/.test(value) ? value : undefined;
}

export function withAdIds(params: ParsedUtm): ParsedUtm {
  return {
    ...params,
    campaignId: numericId(params.utmCampaign),
    adsetId: numericId(params.utmTerm),
    adId: numericId(params.utmContent),
  };
}

export function parseUtmSearch(search: string): ParsedUtm {
  const query = search.startsWith('?') ? search.slice(1) : search;
  const params = new URLSearchParams(query);
  return withAdIds({
    utmSource: sanitizeTrackingValue(params.get('utm_source')),
    utmMedium: sanitizeTrackingValue(params.get('utm_medium')),
    utmCampaign: sanitizeTrackingValue(params.get('utm_campaign')),
    utmTerm: sanitizeTrackingValue(params.get('utm_term')),
    utmContent: sanitizeTrackingValue(params.get('utm_content')),
    utmId: sanitizeTrackingValue(params.get('utm_id')),
    gclid: sanitizeTrackingValue(params.get('gclid')),
    fbclid: sanitizeTrackingValue(params.get('fbclid')),
  });
}

/** Current URL values win. Saved first-touch fills only the gaps, then ids are recomputed. */
export function mergeFirstTouchUtm(
  current: ParsedUtm,
  saved: Partial<ParsedUtm> | null | undefined
): ParsedUtm {
  const merged: ParsedUtm = { ...current };
  if (saved) {
    for (const key of UTM_MERGE_KEYS) {
      if (!merged[key] && saved[key]) {
        merged[key] = saved[key];
      }
    }
  }
  return withAdIds(merged);
}

export function buildFbc(fbclid: string, creationTimeMs: number): string {
  return `fb.1.${creationTimeMs}.${fbclid}`;
}

/**
 * Prefer the _fbc cookie. When it is missing and fbclid is present,
 * build fb.1.<ms>.<fbclid> the way Meta's pixel would.
 */
export function resolveFbc(options: {
  cookieFbc?: string | null;
  fbclid?: string | null;
  nowMs?: number;
}): string | undefined {
  const cookie = options.cookieFbc?.trim();
  if (cookie) return cookie.slice(0, TRACKING_VALUE_MAX_LENGTH);
  const fbclid = sanitizeTrackingValue(options.fbclid ?? undefined);
  if (!fbclid) return undefined;
  return buildFbc(fbclid, options.nowMs ?? Date.now());
}

export function splitCarIdentity(
  company?: string | null,
  yearText?: string | null
): { carBrand?: string; carModel?: string; carYear?: number } {
  const result: { carBrand?: string; carModel?: string; carYear?: number } = {};
  const name = company?.trim().replace(/\s+/g, ' ');
  if (name) {
    const parts = name.split(' ');
    if (parts[0]) result.carBrand = parts[0].slice(0, 100);
    const model = parts.slice(1).join(' ').trim();
    if (model) result.carModel = model.slice(0, 150);
  }
  const yearRaw = yearText?.trim() ?? '';
  if (/^[0-9]+$/.test(yearRaw)) {
    const year = Number(yearRaw);
    if (year >= 1900 && year <= 2100) result.carYear = year;
  }
  return result;
}

export function clientIpFromForwarded(
  forwardedFor: string | null | undefined
): string | undefined {
  if (!forwardedFor) return undefined;
  const first = forwardedFor.split(',')[0]?.trim();
  if (!first) return undefined;
  return first.slice(0, 64);
}

export function formDomainFromHost(
  host: string | null | undefined
): string | undefined {
  if (!host) return undefined;
  const first = host.split(',')[0]?.trim().toLowerCase();
  if (!first) return undefined;
  const withoutPort = first.replace(/:\d+$/, '');
  return withoutPort ? withoutPort.slice(0, 255) : undefined;
}

export function createEventId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return uuidv4();
}

export function isEventId(value: string | null | undefined): value is string {
  return typeof value === 'string' && UUID_RE.test(value.trim());
}
