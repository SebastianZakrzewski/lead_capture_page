import { createHash } from 'crypto';
import { DEFAULT_META_PIXEL_ID } from '@/utils/metaTracking';

const GRAPH_API_VERSION = 'v21.0';

export interface CapiCompleteRegistrationInput {
  eventId: string;
  eventSourceUrl?: string;
  eventTime?: number;
  email?: string | null;
  phone?: string | null;
  firstName?: string | null;
  clientIp?: string | null;
  userAgent?: string | null;
  fbc?: string | null;
  fbp?: string | null;
}

export interface CapiSendResult {
  attempted: boolean;
  sent: boolean;
  error?: string;
}

export function sha256Hex(value: string): string {
  return createHash('sha256').update(value, 'utf8').digest('hex');
}

/** Meta: trim and lowercase. */
export function normalizeEmail(email: string): string | undefined {
  const normalized = email.trim().toLowerCase();
  if (!normalized || !normalized.includes('@')) return undefined;
  return normalized;
}

/**
 * Meta: digits only, no leading zeros, with country code.
 * A 9-digit Polish number from the form gets the 48 prefix.
 */
export function normalizePhone(phone: string): string | undefined {
  const digits = phone.replace(/\D/g, '').replace(/^0+/, '');
  if (!digits) return undefined;
  if (digits.length === 9) return `48${digits}`;
  return digits;
}

/** Meta: lowercase, letters only. Hashed before it leaves the server. */
export function normalizeFirstName(name: string): string | undefined {
  const letters = name
    .trim()
    .toLowerCase()
    .normalize('NFKC')
    .replace(/[^\p{L}]/gu, '');
  return letters || undefined;
}

export function buildCapiUserData(
  input: Pick<
    CapiCompleteRegistrationInput,
    'email' | 'phone' | 'firstName' | 'clientIp' | 'userAgent' | 'fbc' | 'fbp'
  >
): Record<string, string | string[]> {
  const userData: Record<string, string | string[]> = {};
  const email = input.email ? normalizeEmail(input.email) : undefined;
  const phone = input.phone ? normalizePhone(input.phone) : undefined;
  const firstName = input.firstName ? normalizeFirstName(input.firstName) : undefined;
  if (email) userData.em = [sha256Hex(email)];
  if (phone) userData.ph = [sha256Hex(phone)];
  if (firstName) userData.fn = [sha256Hex(firstName)];
  if (input.clientIp?.trim()) userData.client_ip_address = input.clientIp.trim();
  if (input.userAgent?.trim()) userData.client_user_agent = input.userAgent.trim();
  if (input.fbc?.trim()) userData.fbc = input.fbc.trim();
  if (input.fbp?.trim()) userData.fbp = input.fbp.trim();
  return userData;
}

function redact(message: string, token: string): string {
  return message.split(token).join('[redacted]').slice(0, 500);
}

/**
 * Server-side CompleteRegistration for dedup with the browser pixel (same event_id).
 * No META_CAPI_ACCESS_TOKEN means a quiet no-op. Failures are returned, never thrown.
 */
export async function sendCompleteRegistration(
  input: CapiCompleteRegistrationInput,
  deps?: { fetchImpl?: typeof fetch }
): Promise<CapiSendResult> {
  const token = process.env.META_CAPI_ACCESS_TOKEN?.trim();
  if (!token) return { attempted: false, sent: false };

  const pixelId = process.env.META_PIXEL_ID?.trim() || DEFAULT_META_PIXEL_ID;
  const testEventCode = process.env.META_CAPI_TEST_EVENT_CODE?.trim();
  const event: Record<string, unknown> = {
    event_name: 'CompleteRegistration',
    event_time: input.eventTime ?? Math.floor(Date.now() / 1000),
    event_id: input.eventId,
    action_source: 'website',
    user_data: buildCapiUserData(input),
  };
  if (input.eventSourceUrl) event.event_source_url = input.eventSourceUrl;

  const payload: Record<string, unknown> = {
    data: [event],
    access_token: token,
  };
  if (testEventCode) payload.test_event_code = testEventCode;

  const fetchImpl = deps?.fetchImpl ?? fetch;
  try {
    const response = await fetchImpl(
      `https://graph.facebook.com/${GRAPH_API_VERSION}/${pixelId}/events`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(4000),
      }
    );
    const text = await response.text();
    if (!response.ok) {
      return {
        attempted: true,
        sent: false,
        error: redact(text || `CAPI HTTP ${response.status}`, token),
      };
    }
    let parsed: { error?: { message?: string } } | null = null;
    try {
      parsed = text ? (JSON.parse(text) as { error?: { message?: string } }) : null;
    } catch {
      parsed = null;
    }
    if (parsed?.error) {
      return {
        attempted: true,
        sent: false,
        error: redact(parsed.error.message || 'CAPI error', token),
      };
    }
    return { attempted: true, sent: true };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'CAPI request failed';
    return { attempted: true, sent: false, error: redact(message, token) };
  }
}
