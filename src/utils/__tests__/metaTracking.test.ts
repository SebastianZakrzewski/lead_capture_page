/**
 * @jest-environment node
 */
import {
  TRACKING_VALUE_MAX_LENGTH,
  buildFbc,
  mergeFirstTouchUtm,
  numericId,
  parseUtmSearch,
  resolveFbc,
  sanitizeTrackingValue,
  splitCarIdentity,
} from '../metaTracking';

describe('UTM parsing', () => {
  it('strips the hash fragment, trims, and keeps only digit ids', () => {
    const parsed = parseUtmSearch(
      '?utm_source=facebook&utm_medium=%20paid%20&utm_campaign=123%23wycena&utm_term=456&utm_content=789abc&utm_id=%20%20&fbclid=fb%231&gclid=gclid-1'
    );

    expect(parsed.utmSource).toBe('facebook');
    expect(parsed.utmMedium).toBe('paid');
    expect(parsed.utmCampaign).toBe('123');
    expect(parsed.campaignId).toBe('123');
    expect(parsed.utmTerm).toBe('456');
    expect(parsed.adsetId).toBe('456');
    expect(parsed.utmContent).toBe('789abc');
    expect(parsed.adId).toBeUndefined();
    expect(parsed.utmId).toBeUndefined();
    expect(parsed.fbclid).toBe('fb');
    expect(parsed.gclid).toBe('gclid-1');
    expect(numericId('789abc')).toBeUndefined();
    expect(numericId(' 456 ')).toBeUndefined();
    expect(numericId(sanitizeTrackingValue(' 456 '))).toBe('456');
  });

  it('caps values at 500 characters and drops empty ones', () => {
    const long = `${'9'.repeat(TRACKING_VALUE_MAX_LENGTH + 40)}#tail`;
    expect(sanitizeTrackingValue(long)).toHaveLength(TRACKING_VALUE_MAX_LENGTH);
    expect(sanitizeTrackingValue('   #wycena')).toBeUndefined();
    expect(sanitizeTrackingValue(null)).toBeUndefined();
    expect(parseUtmSearch('')).toEqual({
      utmSource: undefined,
      utmMedium: undefined,
      utmCampaign: undefined,
      utmTerm: undefined,
      utmContent: undefined,
      utmId: undefined,
      gclid: undefined,
      fbclid: undefined,
      campaignId: undefined,
      adsetId: undefined,
      adId: undefined,
    });
  });

  it('lets the current URL win and falls back to first-touch', () => {
    const merged = mergeFirstTouchUtm(
      { utmSource: 'google', utmCampaign: 'wiosna' },
      { utmSource: 'facebook', utmMedium: 'paid', utmTerm: '99', fbclid: 'click' }
    );
    expect(merged.utmSource).toBe('google');
    expect(merged.utmMedium).toBe('paid');
    expect(merged.utmCampaign).toBe('wiosna');
    expect(merged.campaignId).toBeUndefined();
    expect(merged.adsetId).toBe('99');
    expect(merged.fbclid).toBe('click');
  });
});

describe('fbc', () => {
  it('builds fb.1.<ms>.<fbclid> and prefers an existing cookie', () => {
    expect(buildFbc('IwAR123', 1710000000000)).toBe('fb.1.1710000000000.IwAR123');
    expect(resolveFbc({ cookieFbc: 'fb.1.1.cookie', fbclid: 'zzz', nowMs: 5 })).toBe(
      'fb.1.1.cookie'
    );
    expect(resolveFbc({ fbclid: '  zzz#extra ', nowMs: 5 })).toBe('fb.1.5.zzz');
    expect(resolveFbc({ cookieFbc: '   ', fbclid: undefined })).toBeUndefined();
    expect(resolveFbc({})).toBeUndefined();
  });
});

describe('car identity', () => {
  it('splits brand, model and a numeric year beside company and jobTitle', () => {
    expect(splitCarIdentity('BMW X5', '2020')).toEqual({
      carBrand: 'BMW',
      carModel: 'X5',
      carYear: 2020,
    });
    expect(splitCarIdentity('  Mercedes   GLC ', 'abc')).toEqual({
      carBrand: 'Mercedes',
      carModel: 'GLC',
    });
    expect(splitCarIdentity('BMW', '1899')).toEqual({ carBrand: 'BMW' });
  });
});
