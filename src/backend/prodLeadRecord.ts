import { LeadSubmissionData } from '@/utils/tracking';
import {
  resolveFbc,
  sanitizeTrackingValue,
  splitCarIdentity,
  withAdIds,
} from '@/utils/metaTracking';
import { toIsoTimestamp } from './leadRecord';

/** form.evapremium.pl (this app) — formularz.evapremium.pl uses 2 per PROD spec. */
export const PROD_FORM_VERSION = 1;

export type ProdLeadInsertRow = Record<string, unknown>;

function buildFullName(lead: LeadSubmissionData): string {
  const parts = [lead.firstName?.trim(), lead.lastName?.trim()].filter(Boolean);
  return parts.join(' ');
}

function carYearText(lead: LeadSubmissionData, carYear?: number): string | null {
  if (carYear != null) return String(carYear);
  const raw = lead.jobTitle?.trim();
  return raw || null;
}

function buildConfiguration(lead: LeadSubmissionData): Record<string, unknown> {
  const config: Record<string, unknown> = {};
  if (lead.industry) config.typ = lead.industry;
  if (lead.structure) config['komórki'] = lead.structure;
  if (lead.materialColor) config['kolor materiału'] = lead.materialColor;
  if (lead.borderColor) config['kolor obszycia'] = lead.borderColor;
  if (lead.completeness) config.zestaw = lead.completeness;
  if (lead.includeHooks === true) config.haczyki = true;
  else if (lead.includeHooks === false) config.haczyki = false;
  return config;
}

function buildSurvey(lead: LeadSubmissionData): Record<string, unknown> | null {
  const survey: Record<string, unknown> = {};
  if (lead.feedbackEaseOfChoice != null) survey.easeOfChoice = lead.feedbackEaseOfChoice;
  if (lead.feedbackFormClarity != null) survey.formClarity = lead.feedbackFormClarity;
  if (lead.feedbackLoadingSpeed != null) survey.loadingSpeed = lead.feedbackLoadingSpeed;
  if (lead.feedbackOverallExperience != null) {
    survey.overallExperience = lead.feedbackOverallExperience;
  }
  if (lead.feedbackWouldRecommend != null) survey.wouldRecommend = lead.feedbackWouldRecommend;
  if (lead.feedbackAdditionalComments) {
    survey.additionalComments = lead.feedbackAdditionalComments;
  }
  return Object.keys(survey).length > 0 ? survey : null;
}

/**
 * Row for evapremium_data.leads (snake_case). Omits bitrix_* / capi_* on insert;
 * those are updated after Bitrix/CAPI attempts.
 */
export function toProdLeadRow(lead: LeadSubmissionData): ProdLeadInsertRow {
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

  const row: ProdLeadInsertRow = {
    full_name: buildFullName(lead),
    phone: lead.phone,
    email: lead.email?.trim() || null,
    car_brand: car.carBrand ?? null,
    car_model: car.carModel ?? null,
    car_year: carYearText(lead, car.carYear),
    car_year_int: car.carYear ?? null,
    configuration: buildConfiguration(lead),
    notes: lead.message?.trim() || null,
    consent_rodo: false,
    consent_text: null,
    consent_at: null,
    utm_source: utm.utmSource ?? null,
    utm_medium: utm.utmMedium ?? null,
    utm_campaign: utm.utmCampaign ?? null,
    utm_content: utm.utmContent ?? null,
    utm_term: utm.utmTerm ?? null,
    utm_id: utm.utmId ?? null,
    gclid: utm.gclid ?? null,
    fbclid: utm.fbclid ?? null,
    fbc: resolveFbc({ cookieFbc: lead.fbc, fbclid: utm.fbclid }) ?? null,
    fbp: lead.fbp ?? null,
    campaign_id: utm.campaignId ?? null,
    adset_id: utm.adsetId ?? null,
    ad_id: utm.adId ?? null,
    event_id: lead.eventId ?? null,
    client_ip: lead.clientIp ?? null,
    user_agent: lead.userAgent || null,
    form_domain: lead.formDomain ?? null,
    landing_url: lead.landingUrl ?? null,
    current_url: lead.currentUrl || null,
    referrer: lead.referrer ?? null,
    session_id: lead.sessionId || null,
    first_visit: toIsoTimestamp(lead.firstVisit),
    status: 'new',
    form_version: PROD_FORM_VERSION,
    survey: buildSurvey(lead),
  };

  return row;
}

/** Same as {@link toProdLeadRow} but without resetting `status` (complete/update path). */
export function toProdLeadUpdateRow(lead: LeadSubmissionData): ProdLeadInsertRow {
  const row = toProdLeadRow(lead);
  delete row.status;
  return row;
}

/** Normalize a PROD row for code that expects legacy camelCase Bitrix fields. */
export function normalizeProdLeadRow(row: Record<string, unknown>): Record<string, unknown> {
  return {
    ...row,
    bitrixSynced: row.bitrix_synced,
    bitrixContactId: row.bitrix_contact_id,
    bitrixDealId: row.bitrix_deal_id,
    bitrixError: row.bitrix_error,
    bitrixSyncedAt: row.bitrix_synced_at,
    bitrix24ContactId: row.bitrix_contact_id,
    bitrix24DealId: row.bitrix_deal_id,
    bitrix24Synced: row.bitrix_synced,
    capiSent: row.capi_sent,
    capiError: row.capi_error,
    eventId: row.event_id,
  };
}

export function toProdBitrixStatusColumns(columns: Record<string, unknown>): Record<string, unknown> {
  const mapped: Record<string, unknown> = {};
  if ('bitrixSynced' in columns) mapped.bitrix_synced = columns.bitrixSynced;
  if ('bitrixContactId' in columns) mapped.bitrix_contact_id = columns.bitrixContactId;
  if ('bitrixDealId' in columns) mapped.bitrix_deal_id = columns.bitrixDealId;
  if ('bitrixError' in columns) mapped.bitrix_error = columns.bitrixError;
  if ('bitrixSyncedAt' in columns) mapped.bitrix_synced_at = columns.bitrixSyncedAt;
  return mapped;
}

export function toProdCapiStatusColumns(columns: Record<string, unknown>): Record<string, unknown> {
  const mapped: Record<string, unknown> = {};
  if ('capiSent' in columns) mapped.capi_sent = columns.capiSent;
  if ('capiError' in columns) mapped.capi_error = columns.capiError;
  return mapped;
}