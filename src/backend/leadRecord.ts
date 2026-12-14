import { LeadSubmissionData } from '@/utils/tracking';
import {
  clientIpFromForwarded,
  createEventId,
  formDomainFromHost,
  isEventId,
  resolveFbc,
  sanitizeTrackingValue,
  splitCarIdentity,
  withAdIds,
} from '@/utils/metaTracking';

export interface RequestMeta {
  forwardedFor?: string | null;
  userAgent?: string | null;
  host?: string | null;
}

function asString(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return trimmed || undefined;
}

function asBoolean(value: unknown): boolean | undefined {
  if (typeof value === 'boolean') return value;
  return undefined;
}

function asNumber(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}

function bounded(value: string | undefined, max: number): string | undefined {
  if (!value) return undefined;
  return value.slice(0, max);
}

function coerceFirstVisit(value: unknown): Date {
  if (value instanceof Date && !Number.isNaN(value.getTime())) return value;
  if (typeof value === 'string' && value.trim()) {
    const parsed = new Date(value);
    if (!Number.isNaN(parsed.getTime())) return parsed;
  }
  return new Date();
}

/**
 * Build the lead from the JSON body plus server-only request meta.
 * Tracking values are sanitized again here so a "#fragment" cannot reach Lead or Bitrix.
 * consentRodo is intentionally left unset (this form has no consent checkbox).
 */
export function assembleLead(
  body: Record<string, unknown>,
  meta: RequestMeta = {}
): LeadSubmissionData {
  const utm = withAdIds({
    utmSource: sanitizeTrackingValue(asString(body.utmSource)),
    utmMedium: sanitizeTrackingValue(asString(body.utmMedium)),
    utmCampaign: sanitizeTrackingValue(asString(body.utmCampaign)),
    utmTerm: sanitizeTrackingValue(asString(body.utmTerm)),
    utmContent: sanitizeTrackingValue(asString(body.utmContent)),
    utmId: sanitizeTrackingValue(asString(body.utmId)),
    gclid: sanitizeTrackingValue(asString(body.gclid)),
    fbclid: sanitizeTrackingValue(asString(body.fbclid)),
  });
  const company = asString(body.company);
  const jobTitle = asString(body.jobTitle);
  const car = splitCarIdentity(company, jobTitle);
  const headerUa = meta.userAgent?.trim();
  const eventId = isEventId(asString(body.eventId))
    ? asString(body.eventId)!.trim()
    : createEventId();

  return {
    firstName: asString(body.firstName) || '',
    lastName: asString(body.lastName),
    phone: asString(body.phone) || '',
    email: asString(body.email),
    company,
    jobTitle,
    industry: asString(body.industry),
    completeness: asString(body.completeness),
    structure: asString(body.structure),
    borderColor: asString(body.borderColor),
    materialColor: asString(body.materialColor),
    includeHooks: asBoolean(body.includeHooks) ?? false,
    message: asString(body.message),
    feedbackEaseOfChoice: asNumber(body.feedbackEaseOfChoice),
    feedbackFormClarity: asNumber(body.feedbackFormClarity),
    feedbackLoadingSpeed: asNumber(body.feedbackLoadingSpeed),
    feedbackOverallExperience: asNumber(body.feedbackOverallExperience),
    feedbackWouldRecommend: asNumber(body.feedbackWouldRecommend),
    feedbackAdditionalComments: asString(body.feedbackAdditionalComments),
    status: asString(body.status),
    step: asNumber(body.step),
    leadId: asString(body.leadId),
    timestamp: asString(body.timestamp),
    isUpdate: body.isUpdate === true,
    sessionId: asString(body.sessionId) || '',
    firstVisit: coerceFirstVisit(body.firstVisit),
    currentUrl: bounded(asString(body.currentUrl), 2000) || '',
    landingUrl: bounded(asString(body.landingUrl), 2000),
    referrer: bounded(asString(body.referrer), 2000),
    userAgent: headerUa || asString(body.userAgent) || '',
    clientIp: clientIpFromForwarded(meta.forwardedFor),
    formDomain: formDomainFromHost(meta.host),
    fbp: bounded(asString(body.fbp), 500),
    fbc: resolveFbc({ cookieFbc: asString(body.fbc), fbclid: utm.fbclid }),
    eventId,
    carBrand: car.carBrand,
    carModel: car.carModel,
    carYear: car.carYear,
    ...utm,
  };
}

export function toIsoTimestamp(value: Date | string | undefined): string | null {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString();
}

/**
 * Columns written to public."Lead".
 * consentRodo / consentText / consentAt are omitted so they stay NULL.
 */
export function toLeadColumns(lead: LeadSubmissionData): Record<string, unknown> {
  const car = splitCarIdentity(lead.company, lead.jobTitle);
  const utm = withAdIds({
    utmSource: sanitizeTrackingValue(lead.utmSource),
    utmMedium: sanitizeTrackingValue(lead.utmMedium),
    utmCampaign: sanitizeTrackingValue(lead.utmCampaign),
    utmTerm: sanitizeTrackingValue(lead.utmTerm),
    utmContent: sanitizeTrackingValue(lead.utmContent),
    utmId: sanitizeTrackingValue(lead.utmId),
    gclid: sanitizeTrackingValue(lead.gclid),
    fbclid: sanitizeTrackingValue(lead.fbclid),
  });

  return {
    firstName: lead.firstName,
    phone: lead.phone,
    email: lead.email ?? null,
    company: lead.company ?? null,
    jobTitle: lead.jobTitle ?? null,
    carBrand: car.carBrand ?? null,
    carModel: car.carModel ?? null,
    carYear: car.carYear ?? null,
    industry: lead.industry ?? null,
    completeness: lead.completeness ?? null,
    structure: lead.structure ?? null,
    borderColor: lead.borderColor ?? null,
    materialColor: lead.materialColor ?? null,
    includeHooks: lead.includeHooks ?? false,
    utmSource: utm.utmSource ?? null,
    utmMedium: utm.utmMedium ?? null,
    utmCampaign: utm.utmCampaign ?? null,
    utmTerm: utm.utmTerm ?? null,
    utmContent: utm.utmContent ?? null,
    utmId: utm.utmId ?? null,
    gclid: utm.gclid ?? null,
    fbclid: utm.fbclid ?? null,
    campaignId: utm.campaignId ?? null,
    adsetId: utm.adsetId ?? null,
    adId: utm.adId ?? null,
    fbc: resolveFbc({ cookieFbc: lead.fbc, fbclid: utm.fbclid }) ?? null,
    fbp: lead.fbp ?? null,
    eventId: lead.eventId ?? null,
    clientIp: lead.clientIp ?? null,
    userAgent: lead.userAgent || null,
    formDomain: lead.formDomain ?? null,
    landingUrl: lead.landingUrl ?? null,
    sessionId: lead.sessionId || null,
    firstVisit: toIsoTimestamp(lead.firstVisit),
    currentUrl: lead.currentUrl || null,
    referrer: lead.referrer ?? null,
    feedbackEaseOfChoice: lead.feedbackEaseOfChoice ?? null,
    feedbackFormClarity: lead.feedbackFormClarity ?? null,
    feedbackLoadingSpeed: lead.feedbackLoadingSpeed ?? null,
    feedbackOverallExperience: lead.feedbackOverallExperience ?? null,
    feedbackWouldRecommend: lead.feedbackWouldRecommend ?? null,
    feedbackAdditionalComments: lead.feedbackAdditionalComments ?? null,
  };
}
