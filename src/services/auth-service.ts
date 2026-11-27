
import { getSupabase } from '@/lib/supabase/client';
import { assertNoError } from '@/lib/supabase/errors';
import { rowToUser, userToRow } from '@/lib/supabase/mappers';
import * as bcrypt from 'bcryptjs';
import type { User } from '@/lib/types';
import { rolePermissions } from '@/lib/types';

const saltRounds = 10;

export async function login(username: string, password: string): Promise<User | null> {
  const supabase = getSupabase();

  if (username === 'admin' && password === 'password') {
    const { data: existing, error } = await supabase
      .from('users')
      .select('*')
      .eq('username', 'admin')
      .maybeSingle();
    assertNoError(error, 'Login');

    if (!existing) {
      const storeId = 'main-branch';
      const { error: storeErr } = await supabase.from('stores').upsert({
        id: storeId,
        name: 'Main Branch',
        location: 'Default Location',
      });
      assertNoError(storeErr, 'Create default store');

      const hashedPassword = await bcrypt.hash(password, saltRounds);
      const adminUser: Omit<User, 'id'> = {
        fullName: 'Admin',
        username: 'admin',
        password: hashedPassword,
        role: 'Admin',
        pin: '',
        isActive: true,
        permissions: rolePermissions.Admin,
        accessibleStoreIds: [storeId],
        defaultStoreId: storeId,
      };
      const { data: inserted, error: userErr } = await supabase
        .from('users')
        .insert(userToRow({ ...adminUser, id: 'initial-admin' }))
        .select()
        .single();
      assertNoError(userErr, 'Create admin user');
      const created = rowToUser(inserted);
      const { password: _p, ...adminOut } = created;
      return { ...adminOut, password: '' } as User;
    }
  }

  const { data, error } = await supabase.from('users').select('*').eq('username', username).maybeSingle();
  assertNoError(error, 'Login');

  if (!data) {
    console.log('No such user!');
    return null;
  }

  const userData = rowToUser(data);

  if (!userData.isActive) {
    throw new Error('This account is inactive. Please contact an administrator.');
  }

  const passwordMatch = await bcrypt.compare(password, userData.password || '');
  if (!passwordMatch) {
    console.log('Password does not match!');
    return null;
  }

  const { password: _pw, ...rest } = userData;
  return { ...rest, password: '' } as User;
}

export async function verifySupervisorPin(storeId: string, pin: string): Promise<boolean> {
  if (!pin || pin.length !== 4) return false;

  const supabase = getSupabase();
  const { data, error } = await supabase
    .from('users')
    .select('id')
    .in('role', ['Supervisor', 'Admin', 'Owner'])
    .eq('pin', pin)
    .eq('is_active', true)
    .contains('accessible_store_ids', [storeId]);

  assertNoError(error, 'Verify PIN');
  return (data?.length ?? 0) > 0;
}