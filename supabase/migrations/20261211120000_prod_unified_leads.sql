-- PROD Supabase (kmepxyervpeujwvgdqtm): unified evapremium_data.leads + partner_share.leady view.
-- Apply manually in the PROD project before deploying form. with PROD_* env vars. Do not run from CI.

-- New nullable columns (no defaults)
ALTER TABLE evapremium_data.leads ADD COLUMN IF NOT EXISTS gclid text;
ALTER TABLE evapremium_data.leads ADD COLUMN IF NOT EXISTS current_url text;
ALTER TABLE evapremium_data.leads ADD COLUMN IF NOT EXISTS session_id text;
ALTER TABLE evapremium_data.leads ADD COLUMN IF NOT EXISTS first_visit timestamptz;
ALTER TABLE evapremium_data.leads ADD COLUMN IF NOT EXISTS form_version integer;
ALTER TABLE evapremium_data.leads ADD COLUMN IF NOT EXISTS survey jsonb;

CREATE INDEX IF NOT EXISTS leads_event_id_idx ON evapremium_data.leads (event_id);
CREATE INDEX IF NOT EXISTS leads_form_domain_created_idx
  ON evapremium_data.leads (form_domain, created_at DESC);

-- Administrator view: preserve existing 20 columns, append attribution + sync columns.
CREATE OR REPLACE VIEW partner_share.leady AS
SELECT
  id,
  created_at,
  full_name,
  phone,
  email,
  car_brand,
  car_model,
  car_year,
  configuration,
  notes,
  consent_rodo,
  consent_text,
  utm_source,
  utm_medium,
  utm_campaign,
  utm_content,
  utm_term,
  referrer,
  landing_url,
  status,
  form_domain,
  utm_id,
  fbclid,
  gclid,
  campaign_id,
  adset_id,
  ad_id,
  event_id,
  current_url,
  car_year_int,
  consent_at,
  bitrix_synced,
  bitrix_contact_id,
  bitrix_deal_id,
  bitrix_error,
  bitrix_synced_at,
  capi_sent,
  capi_error,
  form_version,
  survey
FROM evapremium_data.leads;

GRANT SELECT (
  form_domain,
  utm_id,
  fbclid,
  gclid,
  campaign_id,
  adset_id,
  ad_id,
  event_id,
  current_url,
  car_year_int,
  consent_at,
  bitrix_synced,
  bitrix_contact_id,
  bitrix_deal_id,
  bitrix_error,
  bitrix_synced_at,
  capi_sent,
  capi_error,
  form_version,
  survey
) ON partner_share.leady TO partner_reader;