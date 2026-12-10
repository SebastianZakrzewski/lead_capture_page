import { v4 as uuidv4 } from 'uuid';
import {
  createEventId,
  mergeFirstTouchUtm,
  parseUtmSearch,
  ParsedUtm,
  resolveFbc,
} from '@/utils/metaTracking';

const FIRST_TOUCH_KEY = 'ep_first_touch';
const FIRST_TOUCH_TTL_MS = 90 * 24 * 60 * 60 * 1000;

export interface TrackingData {
  sessionId: string;
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
  utmTerm?: string;
  utmContent?: string;
  utmId?: string;
  campaignId?: string;
  adsetId?: string;
  adId?: string;
  referrer?: string;
  gclid?: string;
  fbclid?: string;
  fbc?: string;
  fbp?: string;
  eventId?: string;
  landingUrl?: string;
  clientIp?: string;
  formDomain?: string;
  carBrand?: string;
  carModel?: string;
  carYear?: number;
  firstVisit: Date;
  currentUrl: string;
  userAgent: string;
}

export interface LeadSubmissionData extends TrackingData {
  firstName: string;
  lastName?: string;
  phone: string;
  email?: string;
  company?: string;
  jobTitle?: string;
  industry?: string;
  completeness?: string;
  structure?: string;
  borderColor?: string;
  materialColor?: string;
  includeHooks?: boolean;
  message?: string;

  feedbackEaseOfChoice?: number;
  feedbackFormClarity?: number;
  feedbackLoadingSpeed?: number;
  feedbackOverallExperience?: number;
  feedbackWouldRecommend?: number;
  feedbackAdditionalComments?: string;

  status?: string;
  step?: number;
  leadId?: string;
  timestamp?: string;
  isUpdate?: boolean;
}

interface FirstTouchRecord extends ParsedUtm {
  savedAt: number;
  landingUrl?: string;
  referrer?: string;
  firstVisit?: string;
}

function readBrowserCookie(name: string): string | undefined {
  if (typeof document === 'undefined' || !document.cookie) return undefined;
  const parts = document.cookie.split(';');
  for (const part of parts) {
    const separator = part.indexOf('=');
    if (separator === -1) continue;
    const key = part.slice(0, separator).trim();
    if (key !== name) continue;
    const raw = part.slice(separator + 1).trim();
    if (!raw) return undefined;
    try {
      return decodeURIComponent(raw);
    } catch {
      return raw;
    }
  }
  return undefined;
}

function readLegacyUtm(): Partial<ParsedUtm> {
  if (typeof localStorage === 'undefined') return {};
  if (!localStorage.getItem('utm_saved')) return {};
  return {
    utmSource: localStorage.getItem('utm_source') || undefined,
    utmMedium: localStorage.getItem('utm_medium') || undefined,
    utmCampaign: localStorage.getItem('utm_campaign') || undefined,
    utmTerm: localStorage.getItem('utm_term') || undefined,
    utmContent: localStorage.getItem('utm_content') || undefined,
    gclid: localStorage.getItem('gclid') || undefined,
    fbclid: localStorage.getItem('fbclid') || undefined,
  };
}

function readFirstTouch(): FirstTouchRecord | null {
  if (typeof localStorage === 'undefined') return null;
  const raw = localStorage.getItem(FIRST_TOUCH_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as FirstTouchRecord;
    if (!parsed?.savedAt || Date.now() - parsed.savedAt > FIRST_TOUCH_TTL_MS) {
      localStorage.removeItem(FIRST_TOUCH_KEY);
      return null;
    }
    return parsed;
  } catch {
    localStorage.removeItem(FIRST_TOUCH_KEY);
    return null;
  }
}

function writeLegacy(params: ParsedUtm): void {
  if (typeof localStorage === 'undefined') return;
  const entries: [string, string | undefined][] = [
    ['utm_source', params.utmSource],
    ['utm_medium', params.utmMedium],
    ['utm_campaign', params.utmCampaign],
    ['utm_term', params.utmTerm],
    ['utm_content', params.utmContent],
    ['gclid', params.gclid],
    ['fbclid', params.fbclid],
  ];
  const hasValue = entries.some(([, value]) => Boolean(value));
  if (!hasValue) return;
  for (const [key, value] of entries) {
    if (value) localStorage.setItem(key, value);
  }
  localStorage.setItem('utm_saved', 'true');
}

/** Remember the first landing (UTM, fbclid, URL, referrer) for 90 days. */
export function captureFirstTouch(): void {
  if (typeof window === 'undefined') return;
  if (readFirstTouch()) return;

  const current = parseUtmSearch(window.location.search);
  const merged = mergeFirstTouchUtm(current, readLegacyUtm());
  const record: FirstTouchRecord = {
    savedAt: Date.now(),
    ...merged,
    landingUrl: window.location.href,
    referrer: document.referrer || undefined,
    firstVisit: localStorage.getItem('first_visit') || new Date().toISOString(),
  };
  localStorage.setItem(FIRST_TOUCH_KEY, JSON.stringify(record));
  writeLegacy(merged);
}

export function getOrCreateSessionId(): string {
  if (typeof window === 'undefined') return '';

  let sessionId = localStorage.getItem('session_id');
  if (!sessionId) {
    sessionId = uuidv4();
    localStorage.setItem('session_id', sessionId);
  }
  return sessionId;
}

export function getOrCreateTrackingData(): TrackingData {
  if (typeof window === 'undefined') {
    return {
      sessionId: '',
      firstVisit: new Date(),
      currentUrl: '',
      userAgent: '',
      eventId: createEventId(),
    };
  }

  captureFirstTouch();
  const sessionId = getOrCreateSessionId();
  let firstVisit = localStorage.getItem('first_visit');
  if (!firstVisit) {
    firstVisit = new Date().toISOString();
    localStorage.setItem('first_visit', firstVisit);
  }

  const saved = readFirstTouch();
  const merged = mergeFirstTouchUtm(parseUtmSearch(window.location.search), saved);
  const storedFirstVisit = saved?.firstVisit || firstVisit;

  return {
    sessionId,
    firstVisit: new Date(storedFirstVisit),
    currentUrl: window.location.href,
    landingUrl: saved?.landingUrl || window.location.href,
    userAgent: navigator.userAgent,
    referrer: saved?.referrer || document.referrer || undefined,
    fbp: readBrowserCookie('_fbp'),
    fbc: resolveFbc({
      cookieFbc: readBrowserCookie('_fbc'),
      fbclid: merged.fbclid,
    }),
    eventId: createEventId(),
    ...merged,
  };
}

export function saveUtmParams(): void {
  captureFirstTouch();
}

export function getSavedUtmParams(): Partial<TrackingData> {
  if (typeof window === 'undefined') return {};
  const saved = readFirstTouch();
  if (saved) {
    return {
      utmSource: saved.utmSource,
      utmMedium: saved.utmMedium,
      utmCampaign: saved.utmCampaign,
      utmTerm: saved.utmTerm,
      utmContent: saved.utmContent,
      utmId: saved.utmId,
      gclid: saved.gclid,
      fbclid: saved.fbclid,
      landingUrl: saved.landingUrl,
      referrer: saved.referrer,
    };
  }
  return readLegacyUtm();
}

export function prepareLeadSubmissionData(formData: {
  firstName: string;
  lastName?: string;
  phone: string;
  email?: string;
  company?: string;
  jobTitle?: string;
  industry?: string;
  completeness?: string;
  structure?: string;
  borderColor?: string;
  materialColor?: string;
  includeHooks?: boolean;
  message?: string;
  feedbackEaseOfChoice?: number;
  feedbackFormClarity?: number;
  feedbackLoadingSpeed?: number;
  feedbackOverallExperience?: number;
  feedbackWouldRecommend?: number;
  feedbackAdditionalComments?: string;
  status?: string;
  step?: number;
  leadId?: string;
  timestamp?: string;
  isUpdate?: boolean;
}): LeadSubmissionData {
  const trackingData = getOrCreateTrackingData();
  return {
    ...formData,
    ...trackingData,
    status: formData.status,
    step: formData.step,
    leadId: formData.leadId,
    timestamp: formData.timestamp,
    isUpdate: formData.isUpdate,
  };
}

export function clearTrackingData(): void {
  if (typeof window === 'undefined') return;
  localStorage.removeItem('session_id');
  localStorage.removeItem('first_visit');
  localStorage.removeItem('utm_source');
  localStorage.removeItem('utm_medium');
  localStorage.removeItem('utm_campaign');
  localStorage.removeItem('utm_term');
  localStorage.removeItem('utm_content');
  localStorage.removeItem('gclid');
  localStorage.removeItem('fbclid');
  localStorage.removeItem('utm_saved');
  localStorage.removeItem(FIRST_TOUCH_KEY);
}
