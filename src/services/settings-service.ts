
import { getSupabase } from '@/lib/supabase/client';
import { assertNoError } from '@/lib/supabase/errors';
import { rowToSystemSettings } from '@/lib/supabase/mappers';
import type { SystemSettings } from '@/lib/types';

const GENERAL_SETTINGS_ID = 'general';

export async function getSystemSettings(): Promise<SystemSettings | null> {
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from('system_settings')
    .select('*')
    .eq('id', GENERAL_SETTINGS_ID)
    .maybeSingle();
  assertNoError(error, 'getSystemSettings');
  if (!data) return null;
  return rowToSystemSettings(data);
}

export async function updateSystemSettings(data: Partial<SystemSettings>): Promise<void> {
  const supabase = getSupabase();
  const { error } = await supabase.from('system_settings').upsert({
    id: GENERAL_SETTINGS_ID,
    eod_report_recipient: data.eodReportRecipient ?? null,
    updated_at: new Date().toISOString(),
  });
  assertNoError(error, 'updateSystemSettings');
}