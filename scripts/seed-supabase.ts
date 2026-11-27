/**
 * Seeds KRAEV Supabase (kraevdb) with demo POS data.
 *
 * Run: npm run seed:supabase
 * Requires: NEXT_PUBLIC_SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY in .env.local
 */

import { config as loadEnv } from 'dotenv';
import * as path from 'path';
import * as bcrypt from 'bcryptjs';
import { createClient } from '@supabase/supabase-js';

loadEnv({ path: path.join(process.cwd(), '.env') });
loadEnv({ path: path.join(process.cwd(), '.env.local') });

const STORE_ID = 'main-branch';
const SEED_STORE_SENTINEL = 'seed-sentinel';

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !serviceKey) {
  console.error('Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env.local');
  process.exit(1);
}

const supabase = createClient(url, serviceKey, { auth: { persistSession: false } });

const CATEGORIES = [
  { id: 'cat-rice-meals', name: 'Rice Meals', description: 'KRAEV signatures', icon: 'UtensilsCrossed' },
  { id: 'cat-sides', name: 'Sides', description: 'Add-ons', icon: 'Salad' },
];

const EXPENSE_CATEGORIES = [
  { id: 'exp-rent', name: 'Rent' },
  { id: 'exp-utilities', name: 'Utilities' },
  { id: 'exp-supplies', name: 'Supplies & packaging' },
  { id: 'exp-food-cost', name: 'Food cost / restock' },
  { id: 'exp-marketing', name: 'Marketing' },
  { id: 'exp-salaries', name: 'Salaries & wages' },
  { id: 'exp-maintenance', name: 'Maintenance' },
  { id: 'exp-other', name: 'Others' },
];

const INVENTORY_ITEMS = [
  { id: 'inv-bun', name: 'Burger bun', unit: 'pcs' },
  { id: 'inv-patty', name: 'Beef patty', unit: 'pcs' },
  { id: 'inv-cheese', name: 'Cheese slice', unit: 'pcs' },
  { id: 'inv-chicken', name: 'Chicken fillet', unit: 'pcs' },
  { id: 'inv-rice', name: 'Rice (portion)', unit: 'cups' },
  { id: 'inv-fries', name: 'Fries (portion)', unit: 'pcs' },
  { id: 'inv-chocochip-mix', name: 'Chocochip cookie mix', unit: 'pcs' },
  { id: 'inv-bread-dough', name: 'Bread dough (portion)', unit: 'pcs' },
];

async function upsert(table: string, rows: Record<string, unknown>[]) {
  const { error } = await supabase.from(table).upsert(rows);
  if (error) throw error;
}

async function seed() {
  const ownerPasswordHash = bcrypt.hashSync('password', 10);
  const iso0 = new Date(0).toISOString();

  await upsert('stores', [
    {
      id: STORE_ID,
      name: 'KRAEV - Main Counter',
      location: 'Fast food — main branch',
    },
  ]);

  await upsert('categories', CATEGORIES);
  await upsert('expense_categories', EXPENSE_CATEGORIES);

  await upsert(
    'inventory_items',
    INVENTORY_ITEMS.map((i) => ({ ...i, tracks_stock: true })),
  );

  await upsert(
    'store_inventory',
    INVENTORY_ITEMS.map((inv) => ({
      id: `${STORE_ID}_${inv.id}`,
      store_id: STORE_ID,
      inventory_item_id: inv.id,
      item_name: inv.name,
      unit: inv.unit,
      stock: 200,
      tracks_stock: true,
    })),
  );

  const { error: delMenuErr } = await supabase.from('menu_items').delete().neq('id', '');
  if (delMenuErr) throw delMenuErr;
  const { error: delBaseErr } = await supabase.from('base_products').delete().neq('id', '');
  if (delBaseErr) throw delBaseErr;

  const MENU_ITEMS = [
    { id: 'menu-barkadahan', name: 'Barkadahan', category: 'Rice Meals', image_url: '/Barkadahan.png', price: 250 },
    { id: 'menu-chicken-sisig', name: 'Chicken Sisig', category: 'Rice Meals', image_url: '/Chicken Sisig.png', price: 99 },
    { id: 'menu-inasal', name: 'Inasal', category: 'Rice Meals', image_url: '/Inasal.png', price: 99 },
    { id: 'menu-extra-rice', name: 'Extra Rice', category: 'Sides', image_url: '', price: 15 },
    { id: 'menu-extra-egg', name: 'Extra Egg', category: 'Sides', image_url: '', price: 15 },
  ] as const;

  await upsert(
    'menu_items',
    MENU_ITEMS.map((item) => ({
      id: item.id,
      name: item.name,
      category: item.category,
      price: item.price,
      image_url: item.image_url,
      ai_hint: item.name.toLowerCase(),
      inventory_consumption: [],
      is_pre_order: false,
      is_custom_price: false,
      available_in_store_ids: [STORE_ID],
    })),
  );

  const oxfordPasswordHash = bcrypt.hashSync('hackmenot', 10);

  await upsert('users', [
    {
      id: 'seed-user-owner',
      full_name: 'KRAEV Owner',
      username: 'owner',
      password: ownerPasswordHash,
      role: 'Owner',
      pin: '1234',
      is_active: true,
      permissions: ['pos', 'tables', 'orders', 'inventory', 'expenses', 'reports', 'settings', 'users'],
      accessible_store_ids: [STORE_ID],
      default_store_id: STORE_ID,
    },
    {
      id: 'user-oxford',
      full_name: 'Kraev Owner',
      username: 'oxford',
      password: oxfordPasswordHash,
      role: 'Owner',
      pin: '',
      is_active: true,
      permissions: ['pos', 'tables', 'orders', 'inventory', 'expenses', 'reports', 'settings', 'users'],
      accessible_store_ids: [STORE_ID],
      default_store_id: STORE_ID,
    },
  ]);

  await upsert('system_settings', [
    { id: 'general', eod_report_recipient: 'oxfordgalawan@gmail.com' },
  ]);

  await upsert('sales', [
    {
      id: 'seed-placeholder-sales',
      store_id: SEED_STORE_SENTINEL,
      items: [],
      subtotal: 0,
      discount: 0,
      total: 0,
      payment_method: 'Cash',
      timestamp: iso0,
      created_at: iso0,
      amount_paid: 0,
      is_paid_in_full: true,
      on_credit: false,
      status: 'COMPLETED',
    },
  ]);

  console.log('KRAEV Supabase seed completed.');
  console.log(`Store: ${STORE_ID} | Login: owner / password (change in production)`);
}

seed().catch((err) => {
  console.error(err);
  process.exit(1);
});