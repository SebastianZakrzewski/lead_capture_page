/**
 * @jest-environment node
 */
import { assembleLead, toLeadColumns } from '../leadRecord';

describe('lead record', () => {
  it('keeps tracking fields, car columns and server meta, and leaves consent unset', () => {
    const lead = assembleLead(
      {
        firstName: 'Jan',
        phone: '123 456 789',
        company: 'BMW X5',
        jobTitle: '2020',
        utmSource: 'facebook',
        utmMedium: 'paid',
        utmCampaign: '123#wycena',
        utmTerm: '456',
        utmContent: '789abc',
        utmId: '111',
        fbclid: 'IwAR123',
        gclid: 'g-1',
        fbp: 'fb.1.9.111',
        eventId: '11111111-1111-4111-8111-111111111111',
        landingUrl: 'https://form.evapremium.pl/?utm_campaign=123%23wycena',
        currentUrl: 'https://form.evapremium.pl/dziekujemy',
        referrer: 'https://facebook.com/',
        sessionId: 'sess-1',
        firstVisit: '2026-01-01T00:00:00.000Z',
        userAgent: 'from-client',
      },
      {
        forwardedFor: '203.0.113.5, 10.0.0.1',
        userAgent: 'ServerAgent/2.0',
        host: 'form.evapremium.pl',
      }
    );

    expect(lead.utmCampaign).toBe('123');
    expect(lead.campaignId).toBe('123');
    expect(lead.adsetId).toBe('456');
    expect(lead.adId).toBeUndefined();
    expect(lead.utmId).toBe('111');
    expect(lead.fbc).toMatch(/^fb\.1\.\d+\.IwAR123$/);
    expect(lead.clientIp).toBe('203.0.113.5');
    expect(lead.userAgent).toBe('ServerAgent/2.0');
    expect(lead.formDomain).toBe('form.evapremium.pl');
    expect(lead.carBrand).toBe('BMW');
    expect(lead.carModel).toBe('X5');
    expect(lead.carYear).toBe(2020);
    expect(lead.company).toBe('BMW X5');
    expect(lead.jobTitle).toBe('2020');
    expect('consentRodo' in lead).toBe(false);

    const columns = toLeadColumns(lead);
    expect(columns.utmSource).toBe('facebook');
    expect(columns.utmCampaign).toBe('123');
    expect(columns.campaignId).toBe('123');
    expect(columns.adId).toBeNull();
    expect(columns.carYear).toBe(2020);
    expect(columns.company).toBe('BMW X5');
    expect(columns.jobTitle).toBe('2020');
    expect(columns.clientIp).toBe('203.0.113.5');
    expect(columns.formDomain).toBe('form.evapremium.pl');
    expect(columns.eventId).toBe('11111111-1111-4111-8111-111111111111');
    expect(columns).not.toHaveProperty('consentRodo');
    expect(columns).not.toHaveProperty('consentText');
    expect(columns).not.toHaveProperty('consentAt');
  });
});
