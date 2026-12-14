/**
 * @jest-environment node
 */
import { assembleLead } from '../leadRecord';
import {
  PROD_FORM_VERSION,
  toProdLeadRow,
} from '../prodLeadRecord';
import { isProdLeadsEnabled } from '../prodDatabase';

describe('prod lead mapping', () => {
  const originalProdUrl = process.env.PROD_SUPABASE_URL;
  const originalProdKey = process.env.PROD_SUPABASE_SERVICE_ROLE_KEY;

  afterEach(() => {
    if (originalProdUrl === undefined) delete process.env.PROD_SUPABASE_URL;
    else process.env.PROD_SUPABASE_URL = originalProdUrl;
    if (originalProdKey === undefined) delete process.env.PROD_SUPABASE_SERVICE_ROLE_KEY;
    else process.env.PROD_SUPABASE_SERVICE_ROLE_KEY = originalProdKey;
  });

  it('maps configuration keys, consent_rodo=false, car year, form_domain and survey', () => {
    const lead = assembleLead(
      {
        firstName: 'Anna',
        lastName: 'Kowalska',
        phone: '600700800',
        email: 'anna@example.com',
        company: 'Audi A4',
        jobTitle: '2019',
        industry: '3d-evapremium-z-rantami',
        structure: 'romby',
        materialColor: 'black',
        borderColor: 'red',
        completeness: 'przod-tyl',
        includeHooks: true,
        message: 'Proszę o kontakt',
        feedbackEaseOfChoice: 5,
        feedbackAdditionalComments: 'OK',
        utmSource: 'meta',
        sessionId: 'sess-abc',
        firstVisit: '2026-06-01T12:00:00.000Z',
        currentUrl: 'https://form.evapremium.pl/koniec',
        landingUrl: 'https://form.evapremium.pl/',
      },
      {
        host: 'form.evapremium.pl',
        forwardedFor: '198.51.100.2',
        userAgent: 'TestAgent/1.0',
      }
    );

    const row = toProdLeadRow(lead);

    expect(row.full_name).toBe('Anna Kowalska');
    expect(row.consent_rodo).toBe(false);
    expect(row.consent_text).toBeNull();
    expect(row.consent_at).toBeNull();
    expect(row.car_year).toBe('2019');
    expect(row.car_year_int).toBe(2019);
    expect(row.car_brand).toBe('Audi');
    expect(row.car_model).toBe('A4');
    expect(row.form_domain).toBe('form.evapremium.pl');
    expect(row.status).toBe('new');
    expect(row.form_version).toBe(PROD_FORM_VERSION);

    expect(row.configuration).toEqual({
      typ: '3d-evapremium-z-rantami',
      'komórki': 'romby',
      'kolor materiału': 'black',
      'kolor obszycia': 'red',
      zestaw: 'przod-tyl',
      haczyki: true,
    });

    expect(row.survey).toEqual({
      easeOfChoice: 5,
      additionalComments: 'OK',
    });
  });

  it('leaves car_year_int null when year is out of range', () => {
    const lead = assembleLead({
      firstName: 'Jan',
      phone: '111',
      company: 'BMW',
      jobTitle: '1800',
    });
    const row = toProdLeadRow(lead);
    expect(row.car_year).toBe('1800');
    expect(row.car_year_int).toBeNull();
  });

  it('isProdLeadsEnabled is false when PROD env vars are missing or blank', () => {
    delete process.env.PROD_SUPABASE_URL;
    delete process.env.PROD_SUPABASE_SERVICE_ROLE_KEY;
    expect(isProdLeadsEnabled()).toBe(false);

    process.env.PROD_SUPABASE_URL = 'https://example.supabase.co';
    process.env.PROD_SUPABASE_SERVICE_ROLE_KEY = '';
    expect(isProdLeadsEnabled()).toBe(false);

    process.env.PROD_SUPABASE_SERVICE_ROLE_KEY = 'secret';
    expect(isProdLeadsEnabled()).toBe(true);
  });
});