-- Meta tracking columns for public."Lead" (Evapremium-leads).
-- Additive only. Nullable, no defaults. Apply manually; the app does not run this file.
-- Quoted camelCase matches the existing table (created with quoted identifiers).

ALTER TABLE public."Lead" ADD COLUMN IF NOT EXISTS "utmId" text;
ALTER TABLE public."Lead" ADD COLUMN IF NOT EXISTS "fbc" text;
ALTER TABLE public."Lead" ADD COLUMN IF NOT EXISTS "fbp" text;
ALTER TABLE public."Lead" ADD COLUMN IF NOT EXISTS "eventId" text;
ALTER TABLE public."Lead" ADD COLUMN IF NOT EXISTS "clientIp" text;
ALTER TABLE public."Lead" ADD COLUMN IF NOT EXISTS "formDomain" text;
ALTER TABLE public."Lead" ADD COLUMN IF NOT EXISTS "landingUrl" text;
ALTER TABLE public."Lead" ADD COLUMN IF NOT EXISTS "campaignId" text;
ALTER TABLE public."Lead" ADD COLUMN IF NOT EXISTS "adsetId" text;
ALTER TABLE public."Lead" ADD COLUMN IF NOT EXISTS "adId" text;
ALTER TABLE public."Lead" ADD COLUMN IF NOT EXISTS "consentRodo" boolean;
ALTER TABLE public."Lead" ADD COLUMN IF NOT EXISTS "consentText" text;
ALTER TABLE public."Lead" ADD COLUMN IF NOT EXISTS "consentAt" timestamptz;
ALTER TABLE public."Lead" ADD COLUMN IF NOT EXISTS "bitrixSynced" boolean;
ALTER TABLE public."Lead" ADD COLUMN IF NOT EXISTS "bitrixContactId" text;
ALTER TABLE public."Lead" ADD COLUMN IF NOT EXISTS "bitrixDealId" text;
ALTER TABLE public."Lead" ADD COLUMN IF NOT EXISTS "bitrixError" text;
ALTER TABLE public."Lead" ADD COLUMN IF NOT EXISTS "bitrixSyncedAt" timestamptz;
ALTER TABLE public."Lead" ADD COLUMN IF NOT EXISTS "carBrand" text;
ALTER TABLE public."Lead" ADD COLUMN IF NOT EXISTS "carModel" text;
ALTER TABLE public."Lead" ADD COLUMN IF NOT EXISTS "carYear" integer;
ALTER TABLE public."Lead" ADD COLUMN IF NOT EXISTS "capiSent" boolean;
ALTER TABLE public."Lead" ADD COLUMN IF NOT EXISTS "capiError" text;
