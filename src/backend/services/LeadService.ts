import { supabase } from '../database';
import { LeadSubmissionData } from '@/utils/tracking';
import { v4 as uuidv4 } from 'uuid';
import { Bitrix24Service, Bitrix24ContactData, Bitrix24DealData } from './Bitrix24Service';
import { mapToBitrix24Contact, mapToBitrix24Deal } from '@/utils/bitrixFieldMapper';
import { toLeadColumns } from '../leadRecord';
import { getProdSupabaseAdmin, isProdLeadsEnabled } from '../prodDatabase';
import {
  normalizeProdLeadRow,
  toProdBitrixStatusColumns,
  toProdCapiStatusColumns,
  toProdLeadRow,
  toProdLeadUpdateRow,
} from '../prodLeadRecord';
import { sendCompleteRegistration } from './metaCapi';

// Funkcje do zarządzania leadami
export class LeadService {
  // Utwórz nowy lead
  static async createLead(leadData: LeadSubmissionData) {
    try {
      console.log('🔍 LeadService.createLead - dane wejściowe:', leadData);
      if (isProdLeadsEnabled()) {
        const { data: lead, error } = await getProdSupabaseAdmin()
          .from('leads')
          .insert(toProdLeadRow(leadData))
          .select()
          .single();

        if (error) {
          console.log('🔍 Błąd podczas tworzenia leada PROD:', error);
          return { success: false, error: 'Błąd podczas tworzenia leada' };
        }

        return { success: true, data: normalizeProdLeadRow(lead as Record<string, unknown>) };
      }

      const now = new Date().toISOString();
      const { data: lead, error } = await supabase
        .from('Lead')
        .insert({
          id: uuidv4(),
          ...toLeadColumns(leadData),
          createdAt: now,
          updatedAt: now,
        })
        .select()
        .single();

      if (error) {
        console.log('🔍 Błąd podczas tworzenia leada:', error); 
        return { success: false, error: 'Błąd podczas tworzenia leada' };
      }

      return { success: true, data: lead };
    } catch (error) {
      console.error('Error creating lead:', error);
      return { success: false, error: 'Błąd podczas tworzenia leada' };
    }
  }

  // Pobierz lead po ID
  static async getLeadById(id: string) {
    try {
      if (isProdLeadsEnabled()) {
        const { data: lead, error } = await getProdSupabaseAdmin()
          .from('leads')
          .select('*')
          .eq('id', id)
          .single();

        if (error) {
          console.error('Supabase PROD error fetching lead:', error);
          return { success: false, error: 'Błąd podczas pobierania leada' };
        }

        return {
          success: true,
          data: normalizeProdLeadRow(lead as Record<string, unknown>),
        };
      }

      const { data: lead, error } = await supabase
        .from('Lead')
        .select('*')
        .eq('id', id)
        .single();

      if (error) {
        console.error('Supabase error fetching lead:', error);
        return { success: false, error: 'Błąd podczas pobierania leada' };
      }

      return { success: true, data: lead };
    } catch (error) {
      console.error('Error fetching lead:', error);
      return { success: false, error: 'Błąd podczas pobierania leada' };
    }
  }

  // Pobierz wszystkie leady z filtrami
  static async getLeads(filters: {
    status?: string[];
    priority?: string[];
    source?: string[];
    campaign?: string[];
    dateFrom?: Date;
    dateTo?: Date;
    assignedTo?: string;
    search?: string;
    page?: number;
    limit?: number;
    sortBy?: string;
    sortOrder?: 'asc' | 'desc';
  }) {
    try {
      const {
        status,
        priority,
        source,
        campaign,
        dateFrom,
        dateTo,
        assignedTo,
        search,
        page = 1,
        limit = 20,
        sortBy = 'createdAt',
        sortOrder = 'desc',
      } = filters;

      let query = supabase.from('Lead').select('*', { count: 'exact' });

      // Apply filters
      if (status?.length) {
        query = query.in('status', status);
      }
      if (priority?.length) {
        query = query.in('priority', priority);
      }
      if (source?.length) {
        query = query.in('utmSource', source);
      }
      if (campaign?.length) {
        query = query.in('utmCampaign', campaign);
      }
      if (assignedTo) {
        query = query.eq('assignedTo', assignedTo);
      }
      if (dateFrom) {
        query = query.gte('createdAt', dateFrom.toISOString());
      }
      if (dateTo) {
        query = query.lte('createdAt', dateTo.toISOString());
      }
      if (search) {
        query = query.or(`firstName.ilike.%${search}%,lastName.ilike.%${search}%,phone.ilike.%${search}%,email.ilike.%${search}%,company.ilike.%${search}%`);
      }

      // Apply sorting
      query = query.order(sortBy, { ascending: sortOrder === 'asc' });

      // Apply pagination
      const from = (page - 1) * limit;
      const to = from + limit - 1;
      query = query.range(from, to);

      const { data: leads, error, count } = await query;

      if (error) {
        console.error('Supabase error fetching leads:', error);
        return { success: false, error: 'Błąd podczas pobierania leadów' };
      }

      return {
        success: true,
        data: {
          leads: leads || [],
          pagination: {
            total: count || 0,
            page,
            limit,
            totalPages: Math.ceil((count || 0) / limit),
            hasNext: page * limit < (count || 0),
            hasPrev: page > 1,
          },
        },
      };
    } catch (error) {
      console.error('Error fetching leads:', error);
      return { success: false, error: 'Błąd podczas pobierania leadów' };
    }
  }

  // Zaktualizuj status leada
  static async updateLeadStatus(id: string, status: string, _userId?: string) {
    try {
      // Get the old lead first
      const { data: oldLead, error: fetchError } = await supabase
        .from('Lead')
        .select('*')
        .eq('id', id)
        .single();

      if (fetchError || !oldLead) {
        return { success: false, error: 'Lead nie został znaleziony' };
      }

      // Update the lead
      const { data: lead, error } = await supabase
        .from('Lead')
        .update({ status })
        .eq('id', id)
        .select()
        .single();

      if (error) {
        console.error('Supabase error updating lead status:', error);
        return { success: false, error: 'Błąd podczas aktualizacji statusu' };
      }

      return { success: true, data: lead };
    } catch (error) {
      console.error('Error updating lead status:', error);
      return { success: false, error: 'Błąd podczas aktualizacji statusu' };
    }
  }

  // Zaktualizuj lead z danymi feedbacku
  static async updateLeadFeedback(id: string, feedbackData: {
    feedbackEaseOfChoice?: number;
    feedbackFormClarity?: number;
    feedbackLoadingSpeed?: number;
    feedbackOverallExperience?: number;
    feedbackWouldRecommend?: number;
    feedbackAdditionalComments?: string;
  }) {
    try {
      console.log('🔄 LeadService.updateLeadFeedback - aktualizuję lead:', id, feedbackData);
      
      const { data: lead, error } = await supabase
        .from('Lead')
        .update({
          feedbackEaseOfChoice: feedbackData.feedbackEaseOfChoice,
          feedbackFormClarity: feedbackData.feedbackFormClarity,
          feedbackLoadingSpeed: feedbackData.feedbackLoadingSpeed,
          feedbackOverallExperience: feedbackData.feedbackOverallExperience,
          feedbackWouldRecommend: feedbackData.feedbackWouldRecommend,
          feedbackAdditionalComments: feedbackData.feedbackAdditionalComments,
          updatedAt: new Date().toISOString(),
        })
        .eq('id', id)
        .select()
        .single();

      if (error) {
        console.error('Supabase error updating lead feedback:', error);
        return { success: false, error: 'Błąd podczas aktualizacji feedbacku' };
      }

      console.log('✅ Lead feedback zaktualizowany pomyślnie:', lead);
      return { success: true, data: lead };
    } catch (error) {
      console.error('Error updating lead feedback:', error);
      return { success: false, error: 'Błąd podczas aktualizacji feedbacku' };
    }
  }

  // Przypisz lead do agenta
  static async assignLead(id: string, assignedTo: string, _userId?: string) {
    try {
      const { data: lead, error } = await supabase
        .from('Lead')
        .update({ assignedTo })
        .eq('id', id)
        .select()
        .single();

      if (error) {
        console.error('Supabase error assigning lead:', error);
        return { success: false, error: 'Błąd podczas przypisywania leada' };
      }

      return { success: true, data: lead };
    } catch (error) {
      console.error('Error assigning lead:', error);
      return { success: false, error: 'Błąd podczas przypisywania leada' };
    }
  }

  // Pobierz leady według statusu
  static async getLeadsByStatus(status: string, limit: number = 10) {
    try {
      const { data: leads, error } = await supabase
        .from('Lead')
        .select('*')
        .eq('status', status)
        .order('createdAt', { ascending: false })
        .limit(limit);

      if (error) {
        console.error('Supabase error fetching leads by status:', error);
        return { success: false, error: 'Błąd podczas pobierania leadów' };
      }

      return { success: true, data: leads || [] };
    } catch (error) {
      console.error('Error fetching leads by status:', error);
      return { success: false, error: 'Błąd podczas pobierania leadów' };
    }
  }

  // Pobierz leady według źródła (UTM)
  static async getLeadsBySource(source: string, limit: number = 10) {
    try {
      const { data: leads, error } = await supabase
        .from('Lead')
        .select('*')
        .eq('utmSource', source)
        .order('createdAt', { ascending: false })
        .limit(limit);

      if (error) {
        console.error('Supabase error fetching leads by source:', error);
        return { success: false, error: 'Błąd podczas pobierania leadów' };
      }

      return { success: true, data: leads || [] };
    } catch (error) {
      console.error('Error fetching leads by source:', error);
      return { success: false, error: 'Błąd podczas pobierania leadów' };
    }
  }

  // Pobierz leady według kampanii
  static async getLeadsByCampaign(campaign: string, limit: number = 10) {
    try {
      const { data: leads, error } = await supabase
        .from('Lead')
        .select('*')
        .eq('utmCampaign', campaign)
        .order('createdAt', { ascending: false })
        .limit(limit);

      if (error) {
        console.error('Supabase error fetching leads by campaign:', error);
        return { success: false, error: 'Błąd podczas pobierania leadów' };
      }

      return { success: true, data: leads || [] };
    } catch (error) {
      console.error('Error fetching leads by campaign:', error);
      return { success: false, error: 'Błąd podczas pobierania leadów' };
    }
  }

  // Pobierz leady według daty
  static async getLeadsByDateRange(dateFrom: Date, dateTo: Date, limit: number = 50) {
    try {
      const { data: leads, error } = await supabase
        .from('Lead')
        .select('*')
        .gte('createdAt', dateFrom.toISOString())
        .lte('createdAt', dateTo.toISOString())
        .order('createdAt', { ascending: false })
        .limit(limit);

      if (error) {
        console.error('Supabase error fetching leads by date range:', error);
        return { success: false, error: 'Błąd podczas pobierania leadów' };
      }

      return { success: true, data: leads || [] };
    } catch (error) {
      console.error('Error fetching leads by date range:', error);
      return { success: false, error: 'Błąd podczas pobierania leadów' };
    }
  }

  // Wyszukaj leady według tekstu
  static async searchLeads(searchTerm: string, limit: number = 20) {
    try {
      const { data: leads, error } = await supabase
        .from('Lead')
        .select('*')
        .or(`firstName.ilike.%${searchTerm}%,lastName.ilike.%${searchTerm}%,phone.ilike.%${searchTerm}%,email.ilike.%${searchTerm}%,company.ilike.%${searchTerm}%,jobTitle.ilike.%${searchTerm}%`)
        .order('createdAt', { ascending: false })
        .limit(limit);

      if (error) {
        console.error('Supabase error searching leads:', error);
        return { success: false, error: 'Błąd podczas wyszukiwania leadów' };
      }

      return { success: true, data: leads || [] };
    } catch (error) {
      console.error('Error searching leads:', error);
      return { success: false, error: 'Błąd podczas wyszukiwania leadów' };
    }
  }

  // Pobierz statystyki leadów
  static async getLeadStats(dateFrom: Date, dateTo: Date) {
    try {
      const { data: leads, error } = await supabase
        .from('Lead')
        .select('*')
        .gte('createdAt', dateFrom.toISOString())
        .lte('createdAt', dateTo.toISOString());

      if (error) {
        console.error('Supabase error fetching lead stats:', error);
        return { success: false, error: 'Błąd podczas pobierania statystyk' };
      }

      const total = leads?.length || 0;
      const converted = leads?.filter(lead => lead.status === 'CONVERTED').length || 0;
      const rate = total > 0 ? (converted / total) * 100 : 0;

      // Group by status
      const byStatus = leads?.reduce((acc, lead) => {
        acc[lead.status] = (acc[lead.status] || 0) + 1;
        return acc;
      }, {} as Record<string, number>) || {};

      // Group by priority
      const byPriority = leads?.reduce((acc, lead) => {
        acc[lead.priority] = (acc[lead.priority] || 0) + 1;
        return acc;
      }, {} as Record<string, number>) || {};

      // Group by source
      const bySource = leads?.reduce((acc, lead) => {
        if (lead.utmSource) {
          acc[lead.utmSource] = (acc[lead.utmSource] || 0) + 1;
        }
        return acc;
      }, {} as Record<string, number>) || {};

      // Group by campaign
      const byCampaign = leads?.reduce((acc, lead) => {
        if (lead.utmCampaign) {
          acc[lead.utmCampaign] = (acc[lead.utmCampaign] || 0) + 1;
        }
        return acc;
      }, {} as Record<string, number>) || {};

      return {
        success: true,
        data: {
          total,
          byStatus,
          byPriority,
          bySource,
          byCampaign,
          conversionRate: rate,
          averageResponseTime: 0, // Not implemented in current schema
        },
      };
    } catch (error) {
      console.error('Error fetching lead stats:', error);
      return { success: false, error: 'Błąd podczas pobierania statystyk' };
    }
  }

  /**
   * Mapuje dane z formularza na dane kontaktu Bitrix24
   */
  private static mapToBitrix24Contact(leadData: LeadSubmissionData): Bitrix24ContactData {
    return mapToBitrix24Contact(leadData);
  }

  /**
   * Mapuje dane z formularza na dane deala Bitrix24
   */
  private static mapToBitrix24Deal(leadData: LeadSubmissionData): Omit<Bitrix24DealData, 'CONTACT_ID'> {
    return mapToBitrix24Deal(leadData);
  }


  /**
   * Tworzy częściowy lead (bez integracji Bitrix24)
   */
  static async createPartialLead(leadData: LeadSubmissionData) {
    try {
      console.log('🔄 LeadService: Rozpoczynam tworzenie częściowego leada');
      
      // Zapisz tylko w Supabase bez integracji Bitrix24
      const leadResult = await this.createLead(leadData);
      
      if (!leadResult.success) {
        return leadResult;
      }

      console.log('✅ Częściowy lead zapisany w Supabase:', leadResult.data.id);

      return {
        success: true,
        data: leadResult.data,
        message: 'Częściowy lead zapisany. Klient może dokończyć konfigurację później.'
      };
    } catch (error) {
      console.error('❌ Błąd tworzenia częściowego leada:', error);
      return { success: false, error: 'Błąd podczas tworzenia częściowego leada' };
    }
  }

  private static async writeLeadColumns(id: string, columns: Record<string, unknown>) {
    try {
      if (isProdLeadsEnabled()) {
        const prodColumns = {
          ...toProdBitrixStatusColumns(columns),
          ...toProdCapiStatusColumns(columns),
        };
        if (Object.keys(prodColumns).length === 0) return;
        const { error } = await getProdSupabaseAdmin()
          .from('leads')
          .update(prodColumns)
          .eq('id', id);
        if (error) console.error('Lead column update failed');
        return;
      }

      const { error } = await supabase.from('Lead').update(columns).eq('id', id);
      if (error) console.error('Lead column update failed');
    } catch {
      console.error('Lead column update failed');
    }
  }

  /**
   * Bitrix failure must not fail the lead save. Outcome is stored on the new bitrix* columns
   * and on the legacy bitrix24* columns the update path already reads.
   */
  private static async syncBitrix(
    leadId: string,
    leadData: LeadSubmissionData,
    existing?: { contactId?: string | number | null; dealId?: string | number | null }
  ) {
    const now = new Date().toISOString();
    const contactData = this.mapToBitrix24Contact(leadData);
    const dealData = this.mapToBitrix24Deal(leadData);

    try {
      if (existing?.dealId) {
        const contactIdNumber = Number(existing.contactId);
        const dealIdNumber = Number(existing.dealId);
        const contactUpdate = await Bitrix24Service.updateContact(contactIdNumber, contactData);
        const dealUpdate = await Bitrix24Service.updateDeal(dealIdNumber, {
          ...dealData,
          CONTACT_ID: Number.isFinite(contactIdNumber) ? contactIdNumber : undefined,
        });
        if (!contactUpdate.success || !dealUpdate.success) {
          const message = (contactUpdate.error || dealUpdate.error || 'Bitrix24 update failed').slice(0, 1000);
          await this.writeLeadColumns(leadId, {
            bitrixSynced: false,
            bitrixError: message,
            bitrixSyncedAt: now,
            bitrix24Synced: false,
            updatedAt: now,
          });
          return { bitrixSynced: false as const, error: message };
        }
        await this.writeLeadColumns(leadId, {
          bitrixSynced: true,
          bitrixContactId: existing.contactId != null ? String(existing.contactId) : null,
          bitrixDealId: String(existing.dealId),
          bitrixError: null,
          bitrixSyncedAt: now,
          bitrix24ContactId: existing.contactId,
          bitrix24DealId: existing.dealId,
          bitrix24Synced: true,
          updatedAt: now,
        });
        return {
          bitrixSynced: true as const,
          bitrix24ContactId: existing.contactId,
          bitrix24DealId: existing.dealId,
        };
      }

      const bitrixResult = await Bitrix24Service.createDealWithContact(contactData, dealData);
      if (!bitrixResult.success) {
        const message = (bitrixResult.error || 'Bitrix24 sync failed').slice(0, 1000);
        await this.writeLeadColumns(leadId, {
          bitrixSynced: false,
          bitrixError: message,
          bitrixSyncedAt: now,
          bitrix24Synced: false,
          updatedAt: now,
        });
        return { bitrixSynced: false as const, error: message };
      }

      await this.writeLeadColumns(leadId, {
        bitrixSynced: true,
        bitrixContactId: bitrixResult.contactId != null ? String(bitrixResult.contactId) : null,
        bitrixDealId: bitrixResult.dealId != null ? String(bitrixResult.dealId) : null,
        bitrixError: null,
        bitrixSyncedAt: now,
        bitrix24ContactId: bitrixResult.contactId,
        bitrix24DealId: bitrixResult.dealId,
        bitrix24Synced: true,
        updatedAt: now,
      });
      return {
        bitrixSynced: true as const,
        bitrix24ContactId: bitrixResult.contactId,
        bitrix24DealId: bitrixResult.dealId,
      };
    } catch (error) {
      const message = (error instanceof Error ? error.message : 'Bitrix24 sync failed').slice(0, 1000);
      console.error('Bitrix sync failed');
      await this.writeLeadColumns(leadId, {
        bitrixSynced: false,
        bitrixError: message,
        bitrixSyncedAt: now,
        bitrix24Synced: false,
        updatedAt: now,
      });
      return { bitrixSynced: false as const, error: message };
    }
  }

  /** CAPI errors never fail the user response. Missing token is a no-op. */
  private static async recordCapi(leadId: string, leadData: LeadSubmissionData) {
    try {
      const eventSourceUrl =
        leadData.currentUrl ||
        leadData.landingUrl ||
        (leadData.formDomain ? `https://${leadData.formDomain}/` : undefined);
      const result = await sendCompleteRegistration({
        eventId: leadData.eventId || uuidv4(),
        eventSourceUrl,
        email: leadData.email,
        phone: leadData.phone,
        firstName: leadData.firstName,
        clientIp: leadData.clientIp,
        userAgent: leadData.userAgent,
        fbc: leadData.fbc,
        fbp: leadData.fbp,
      });
      if (!result.attempted) return;
      await this.writeLeadColumns(leadId, {
        capiSent: result.sent,
        capiError: result.sent ? null : (result.error || 'CAPI failed').slice(0, 1000),
        updatedAt: new Date().toISOString(),
      });
    } catch {
      console.error('CAPI recording failed');
    }
  }

  /**
   * Tworzy lead z integracją Bitrix24
   */
  static async createLeadWithBitrix24(
    leadData: LeadSubmissionData,
    options?: { trackConversion?: boolean }
  ) {
    try {
      console.log('🚀 LeadService: Rozpoczynam tworzenie leada z integracją Bitrix24');

      const leadResult = await this.createLead(leadData);
      if (!leadResult.success) {
        return leadResult;
      }

      console.log('✅ Lead zapisany w Supabase:', leadResult.data.id);
      const bitrix = await this.syncBitrix(leadResult.data.id, leadData);
      if (options?.trackConversion !== false) {
        await this.recordCapi(leadResult.data.id, leadData);
      }

      return {
        success: true as const,
        data: {
          ...leadResult.data,
          eventId: leadData.eventId,
          bitrix24ContactId: bitrix.bitrix24ContactId,
          bitrix24DealId: bitrix.bitrix24DealId,
        },
        message: bitrix.bitrixSynced
          ? 'Lead utworzony i zsynchronizowany z Bitrix24'
          : 'Lead zapisany lokalnie, ale nie udało się zsynchronizować z Bitrix24',
        ...(bitrix.bitrixSynced
          ? {}
          : {
              warning: 'Lead zapisany lokalnie, ale nie udało się zsynchronizować z Bitrix24',
              error: bitrix.error,
            }),
      };
    } catch (error) {
      console.error('❌ Błąd tworzenia leada:', error);
      return { success: false as const, error: 'Błąd podczas tworzenia leada' };
    }
  }

  /**
   * Aktualizuje istniejący lead z integracją Bitrix24
   */
  static async updateLeadWithBitrix24(
    leadId: string,
    leadData: LeadSubmissionData,
    options?: { trackConversion?: boolean }
  ) {
    try {
      console.log('🔄 LeadService: Rozpoczynam aktualizację leada z integracją Bitrix24, ID:', leadId);

      const existingLeadResult = await this.getLeadById(leadId);
      if (!existingLeadResult.success) {
        console.log('❌ Nie znaleziono leada do aktualizacji, tworzę nowy...');
        return await this.createLeadWithBitrix24(leadData, options);
      }

      const existingLead = existingLeadResult.data;
      console.log('✅ Znaleziono istniejący lead:', existingLead.id);

      let updatedLead: Record<string, unknown>;
      if (isProdLeadsEnabled()) {
        const { data, error: updateError } = await getProdSupabaseAdmin()
          .from('leads')
          .update(toProdLeadUpdateRow(leadData))
          .eq('id', existingLead.id)
          .select()
          .single();

        if (updateError || !data) {
          console.error('Lead update failed');
          return { success: false as const, error: 'Błąd podczas aktualizacji leada' };
        }
        updatedLead = normalizeProdLeadRow(data as Record<string, unknown>);
      } else {
        const { data, error: updateError } = await supabase
          .from('Lead')
          .update({
            ...toLeadColumns(leadData),
            updatedAt: new Date().toISOString(),
          })
          .eq('id', existingLead.id)
          .select()
          .single();

        if (updateError || !data) {
          console.error('Lead update failed');
          return { success: false as const, error: 'Błąd podczas aktualizacji leada' };
        }
        updatedLead = data as Record<string, unknown>;
      }

      const existingDealId = existingLead.bitrixDealId || existingLead.bitrix24DealId;
      const existingContactId = existingLead.bitrixContactId || existingLead.bitrix24ContactId;
      const bitrix = await this.syncBitrix(existingLead.id, leadData, {
        contactId: existingContactId,
        dealId: existingDealId,
      });

      if (options?.trackConversion !== false && existingLead.capiSent !== true) {
        await this.recordCapi(existingLead.id, leadData);
      }

      return {
        success: true as const,
        data: {
          ...updatedLead,
          eventId: leadData.eventId || updatedLead.eventId,
          bitrix24ContactId: bitrix.bitrix24ContactId ?? existingContactId,
          bitrix24DealId: bitrix.bitrix24DealId ?? existingDealId,
        },
        message: 'Lead zaktualizowany i zsynchronizowany z Bitrix24',
      };
    } catch (error) {
      console.error('❌ Błąd aktualizacji leada:', error);
      return { success: false as const, error: 'Błąd podczas aktualizacji leada' };
    }
  }

}
