
import { getSupabase } from '@/lib/supabase/client';
import { assertNoError } from '@/lib/supabase/errors';
import { rowToUser, userToRow } from '@/lib/supabase/mappers';
import type { User } from '@/lib/types';
import * as bcrypt from 'bcryptjs';

const saltRounds = 10;

function newId(): string {
  return typeof crypto !== 'undefined' && crypto.randomUUID
    ? crypto.randomUUID()
    : `user-${Date.now()}`;
}

export async function getUsers(): Promise<User[]> {
  const supabase = getSupabase();
  const { data, error } = await supabase.from('users').select('*').order('full_name');
  assertNoError(error, 'getUsers');
  return (data ?? []).map((row) => {
    const u = rowToUser(row);
    const { password: _p, ...rest } = u;
    return { ...rest, password: '' } as User;
  });
}

export async function addUser(user: Omit<User, 'id'>): Promise<User> {
  const hashedPassword = await bcrypt.hash(user.password!, saltRounds);
  const id = newId();
  const { error } = await supabaseFromInsert(user, hashedPassword, id);
  const { password: _p, ...userData } = user;
  return { id, ...userData, password: '' } as User;
}

async function supabaseFromInsert(user: Omit<User, 'id'>, hashedPassword: string, id: string) {
  const supabase = getSupabase();
  const { error } = await supabase
    .from('users')
    .insert(userToRow({ ...user, id, password: hashedPassword }));
  assertNoError(error, 'addUser');
}

export async function updateUser(userId: string, data: Partial<Omit<User, 'id'>>): Promise<void> {
  const supabase = getSupabase();
  const patch: Record<string, unknown> = {};
  if (data.fullName !== undefined) patch.full_name = data.fullName;
  if (data.username !== undefined) patch.username = data.username;
  if (data.role !== undefined) patch.role = data.role;
  if (data.pin !== undefined) patch.pin = data.pin;
  if (data.isActive !== undefined) patch.is_active = data.isActive;
  if (data.permissions !== undefined) patch.permissions = data.permissions;
  if (data.accessibleStoreIds !== undefined) patch.accessible_store_ids = data.accessibleStoreIds;
  if (data.defaultStoreId !== undefined) patch.default_store_id = data.defaultStoreId;
  if (data.password) {
    patch.password = await bcrypt.hash(data.password, saltRounds);
  }

  const { error } = await supabase.from('users').update(patch).eq('id', userId);
  assertNoError(error, 'updateUser');
}

export async function deleteUser(userId: string): Promise<void> {
  const supabase = getSupabase();
  const { error } = await supabase.from('users').delete().eq('id', userId);
  assertNoError(error, 'deleteUser');
}

interface UpdateUserProfileData {
  userId: string;
  currentPassword?: string;
  newPassword?: string;
  pin?: string;
}

export async function updateUserProfile({
  userId,
  currentPassword,
  newPassword,
  pin,
}: UpdateUserProfileData): Promise<void> {
  const supabase = getSupabase();
  const { data, error } = await supabase.from('users').select('*').eq('id', userId).maybeSingle();
  assertNoError(error, 'updateUserProfile');

  if (!data) throw new Error('User not found.');
  if (!currentPassword) throw new Error('Current password is required to make any changes.');

  const userData = rowToUser(data);
  const passwordMatch = await bcrypt.compare(currentPassword, userData.password || '');
  if (!passwordMatch) throw new Error('The current password you entered is incorrect.');

  const patch: Record<string, unknown> = {};
  if (newPassword) patch.password = await bcrypt.hash(newPassword, saltRounds);
  if (pin !== undefined) patch.pin = pin;
  if (Object.keys(patch).length === 0) return;

  const { error: updErr } = await supabase.from('users').update(patch).eq('id', userId);
  assertNoError(updErr, 'updateUserProfile');
}