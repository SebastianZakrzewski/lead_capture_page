/**
 * @jest-environment node
 */
import { NextRequest } from 'next/server';
import { POST } from '../route';
import { LeadService } from '@/backend/services/LeadService';

jest.mock('@/backend/database', () => ({
  checkConnection: jest.fn(async () => ({ success: true })),
}));

jest.mock('@/backend/services/LeadService', () => ({
  LeadService: {
    createLeadWithBitrix24: jest.fn(async () => ({
      success: true,
      data: { id: 'lead-1', bitrix24DealId: 9, bitrix24ContactId: 8 },
    })),
    updateLeadWithBitrix24: jest.fn(),
  },
}));

describe('POST /api/leads', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('passes sanitized tracking through to the lead service instead of rebuilding it', async () => {
    const request = new NextRequest('https://form.evapremium.pl/api/leads', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-forwarded-for': '203.0.113.5, 10.0.0.1',
        'user-agent': 'ServerAgent/2.0',
        host: 'form.evapremium.pl',
      },
      body: JSON.stringify({
        firstName: 'Jan',
        phone: '123 456 789',
        company: 'BMW X5',
        jobTitle: '2020',
        status: 'complete',
        utmSource: 'facebook',
        utmMedium: 'paid',
        utmCampaign: '123#wycena',
        utmTerm: '456',
        utmContent: '789abc',
        utmId: '111',
        fbclid: 'IwAR123',
        currentUrl: 'https://form.evapremium.pl/',
        landingUrl: 'https://form.evapremium.pl/?utm_campaign=123',
        referrer: 'https://m.facebook.com/',
        eventId: '11111111-1111-4111-8111-111111111111',
        fbp: 'fb.1.9.111',
        userAgent: 'from-client',
      }),
    });

    const response = await POST(request);
    const json = await response.json();

    expect(response.status).toBe(200);
    expect(json.success).toBe(true);
    expect(json.eventId).toBe('11111111-1111-4111-8111-111111111111');

    const create = LeadService.createLeadWithBitrix24 as jest.Mock;
    expect(create).toHaveBeenCalledTimes(1);
    const [lead, options] = create.mock.calls[0];
    expect(options).toEqual({ trackConversion: true });
    expect(lead.utmSource).toBe('facebook');
    expect(lead.utmCampaign).toBe('123');
    expect(lead.campaignId).toBe('123');
    expect(lead.adsetId).toBe('456');
    expect(lead.adId).toBeUndefined();
    expect(lead.fbclid).toBe('IwAR123');
    expect(lead.fbc).toMatch(/^fb\.1\.\d+\.IwAR123$/);
    expect(lead.fbp).toBe('fb.1.9.111');
    expect(lead.clientIp).toBe('203.0.113.5');
    expect(lead.userAgent).toBe('ServerAgent/2.0');
    expect(lead.formDomain).toBe('form.evapremium.pl');
    expect(lead.carBrand).toBe('BMW');
    expect(lead.carModel).toBe('X5');
    expect(lead.carYear).toBe(2020);
    expect(lead.company).toBe('BMW X5');
    expect(lead.jobTitle).toBe('2020');
    expect(lead.consentRodo).toBeUndefined();
  });
});
