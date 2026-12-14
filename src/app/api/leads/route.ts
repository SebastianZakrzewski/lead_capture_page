import { NextRequest, NextResponse } from 'next/server';
import { LeadService } from '@/backend/services/LeadService';
import { checkConnection } from '@/backend/database';
import { assembleLead } from '@/backend/leadRecord';

export async function POST(request: NextRequest) {
  try {
    const dbStatus = await checkConnection();
    if (!dbStatus.success) {
      console.error('Database connection failed');
      return NextResponse.json(
        { error: 'Błąd połączenia z bazą danych' },
        { status: 500 }
      );
    }

    const body = (await request.json()) as Record<string, unknown>;
    const leadData = assembleLead(body, {
      forwardedFor: request.headers.get('x-forwarded-for'),
      userAgent: request.headers.get('user-agent'),
      host: request.headers.get('x-forwarded-host') || request.headers.get('host'),
    });

    if (!leadData.firstName || !leadData.phone) {
      return NextResponse.json(
        { error: 'Brak wymaganych pól: firstName i phone' },
        { status: 400 }
      );
    }

    const isPartialSave = body.status === 'partial';
    const isCompleteSave = body.status === 'complete';
    const trackConversion = !isPartialSave;

    let result;
    if (isPartialSave) {
      result = await LeadService.createLeadWithBitrix24(leadData, { trackConversion: false });
    } else if (isCompleteSave && leadData.isUpdate && typeof body.leadId === 'string') {
      result = await LeadService.updateLeadWithBitrix24(body.leadId, leadData, {
        trackConversion: true,
      });
    } else if (isCompleteSave) {
      result = await LeadService.createLeadWithBitrix24(leadData, { trackConversion: true });
    } else {
      result = await LeadService.createLeadWithBitrix24(leadData, { trackConversion });
    }

    if (!result.success) {
      console.error('Lead save failed');
      return NextResponse.json(
        { error: 'Nie udało się zapisać leada w bazie danych' },
        { status: 500 }
      );
    }

    const message = isPartialSave
      ? 'Częściowe dane zostały zapisane i zsynchronizowane z Bitrix24. Klient może dokończyć konfigurację później.'
      : 'Lead został pomyślnie zapisany i zsynchronizowany z Bitrix24';

    return NextResponse.json(
      {
        success: true,
        message,
        leadId: result.data.id,
        eventId: result.data.eventId || leadData.eventId,
        status: body.status,
        step: body.step,
        bitrix24DealId: result.data.bitrix24DealId,
        bitrix24ContactId: result.data.bitrix24ContactId,
        timestamp: leadData.timestamp || new Date().toISOString(),
      },
      { status: 200 }
    );
  } catch {
    console.error('Lead API failed');
    return NextResponse.json(
      { error: 'Wewnętrzny błąd serwera' },
      { status: 500 }
    );
  }
}

export async function OPTIONS() {
  return new NextResponse(null, {
    status: 200,
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
    },
  });
}
