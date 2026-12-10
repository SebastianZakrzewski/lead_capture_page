/**
 * @jest-environment node
 */
import { mapToBitrix24Deal } from '../bitrixFieldMapper';
import { LeadSubmissionData } from '../tracking';

const lead = (overrides: Partial<LeadSubmissionData> = {}): LeadSubmissionData => ({
  firstName: 'Jan',
  phone: '123456789',
  sessionId: 'sess',
  firstVisit: new Date('2026-01-01T00:00:00.000Z'),
  currentUrl: 'https://form.evapremium.pl/',
  userAgent: 'ua',
  ...overrides,
});

describe('Bitrix deal UTM', () => {
  it('sends sanitized standard UTM fields and no new UF_CRM keys', () => {
    const deal = mapToBitrix24Deal(
      lead({
        utmSource: 'facebook',
        utmMedium: ' paid ',
        utmCampaign: '123#wycena',
        utmTerm: '456',
        utmContent: '789abc',
        company: 'BMW X5',
        jobTitle: '2020',
      })
    );

    expect(deal.UTM_SOURCE).toBe('facebook');
    expect(deal.UTM_MEDIUM).toBe('paid');
    expect(deal.UTM_CAMPAIGN).toBe('123');
    expect(deal.UTM_TERM).toBe('456');
    expect(deal.UTM_CONTENT).toBe('789abc');
    expect(deal.UF_CRM_1757178018809).toBe('BMW X5');
    expect(deal.UF_CRM_1757178102552).toBe('2020');
    expect(Object.keys(deal).some((key) => key.startsWith('UF_CRM_') && key.includes('UTM'))).toBe(
      false
    );
  });
});
