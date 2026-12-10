/**
 * @jest-environment node
 */
import {
  buildCapiUserData,
  normalizeEmail,
  normalizeFirstName,
  normalizePhone,
  sendCompleteRegistration,
  sha256Hex,
} from '../metaCapi';

const EMAIL_HASH = '973dfe463ec85785f5f95af5ba3906eedb2d931c24e69824a89ea65dba4e813b';
const PHONE_HASH = '0e66ecb25e93d63ed59772814110d44a1805fe25450a31cab49c72c450477c93';
const NAME_HASH = '6a0ac0fd972c325d6ca5512b67a5e0ad996c4a3e9b59971d125164e6d4db1a1c';

describe('CAPI user_data hashing', () => {
  const originalToken = process.env.META_CAPI_ACCESS_TOKEN;
  const originalPixel = process.env.META_PIXEL_ID;
  const originalTestCode = process.env.META_CAPI_TEST_EVENT_CODE;

  afterEach(() => {
    restoreEnv('META_CAPI_ACCESS_TOKEN', originalToken);
    restoreEnv('META_PIXEL_ID', originalPixel);
    restoreEnv('META_CAPI_TEST_EVENT_CODE', originalTestCode);
  });

  it('normalizes and hashes em, ph and fn', () => {
    expect(normalizeEmail(' Test@Example.com ')).toBe('test@example.com');
    expect(normalizePhone('123 456 789')).toBe('48123456789');
    expect(normalizePhone('+48 600 700 800')).toBe('48600700800');
    expect(normalizePhone('0048600700800')).toBe('48600700800');
    expect(normalizeFirstName('Jan')).toBe('jan');

    expect(sha256Hex('test@example.com')).toBe(EMAIL_HASH);
    expect(sha256Hex('48123456789')).toBe(PHONE_HASH);
    expect(sha256Hex('jan')).toBe(NAME_HASH);

    const userData = buildCapiUserData({
      email: ' Test@Example.com ',
      phone: '123 456 789',
      firstName: 'Jan',
      clientIp: '203.0.113.5',
      userAgent: 'TestAgent/1.0',
      fbc: 'fb.1.5.zzz',
      fbp: 'fb.1.9.111',
    });

    expect(userData.em).toEqual([EMAIL_HASH]);
    expect(userData.ph).toEqual([PHONE_HASH]);
    expect(userData.fn).toEqual([NAME_HASH]);
    expect(userData.client_ip_address).toBe('203.0.113.5');
    expect(userData.client_user_agent).toBe('TestAgent/1.0');
    expect(userData.fbc).toBe('fb.1.5.zzz');
    expect(userData.fbp).toBe('fb.1.9.111');
    expect(JSON.stringify(userData)).not.toContain('Test@Example.com');
    expect(JSON.stringify(userData)).not.toContain('123 456 789');
  });

  it('does nothing when the access token is missing', async () => {
    delete process.env.META_CAPI_ACCESS_TOKEN;
    const fetchImpl = jest.fn();
    const result = await sendCompleteRegistration(
      { eventId: '11111111-1111-4111-8111-111111111111', phone: '123456789' },
      { fetchImpl: fetchImpl as unknown as typeof fetch }
    );
    expect(result).toEqual({ attempted: false, sent: false });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('posts CompleteRegistration with the same event_id and does not throw on failure', async () => {
    process.env.META_CAPI_ACCESS_TOKEN = 'test-token';
    process.env.META_PIXEL_ID = '999';
    process.env.META_CAPI_TEST_EVENT_CODE = 'TEST123';
    const fetchImpl = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      text: async () => JSON.stringify({ events_received: 1 }),
    });

    const result = await sendCompleteRegistration(
      {
        eventId: '11111111-1111-4111-8111-111111111111',
        eventTime: 1_700_000_000,
        eventSourceUrl: 'https://form.evapremium.pl/?utm_campaign=123',
        email: ' Test@Example.com ',
        phone: '123 456 789',
        firstName: 'Jan',
        clientIp: '203.0.113.5',
        userAgent: 'TestAgent/1.0',
        fbc: 'fb.1.5.zzz',
        fbp: 'fb.1.9.111',
      },
      { fetchImpl: fetchImpl as unknown as typeof fetch }
    );

    expect(result).toEqual({ attempted: true, sent: true });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    const [url, init] = fetchImpl.mock.calls[0];
    expect(url).toBe('https://graph.facebook.com/v21.0/999/events');
    expect(url).not.toContain('test-token');
    const body = JSON.parse(init.body as string);
    expect(body.access_token).toBe('test-token');
    expect(body.test_event_code).toBe('TEST123');
    expect(body.data[0]).toMatchObject({
      event_name: 'CompleteRegistration',
      event_time: 1_700_000_000,
      event_id: '11111111-1111-4111-8111-111111111111',
      action_source: 'website',
      event_source_url: 'https://form.evapremium.pl/?utm_campaign=123',
    });
    expect(body.data[0].user_data.em).toEqual([EMAIL_HASH]);
    expect(body.data[0].user_data.ph).toEqual([PHONE_HASH]);
    expect(JSON.stringify(body.data[0].user_data)).not.toContain('example.com');

    fetchImpl.mockRejectedValueOnce(new Error('network down'));
    const failed = await sendCompleteRegistration(
      { eventId: '11111111-1111-4111-8111-111111111111' },
      { fetchImpl: fetchImpl as unknown as typeof fetch }
    );
    expect(failed.attempted).toBe(true);
    expect(failed.sent).toBe(false);
    expect(failed.error).toContain('network down');
  });
});

function restoreEnv(name: string, value: string | undefined) {
  if (value === undefined) delete process.env[name];
  else process.env[name] = value;
}
