import { toDate } from './dates';
import type {
  BaseProduct,
  Category,
  ConsignmentIncome,
  EodReport,
  Expense,
  ExpenseCategory,
  InventoryItem,
  InventoryLog,
  MenuItem,
  KitchenQueueEntry,
  KitchenQueueItemLine,
  OpenOrder,
  Payment,
  RegularCustomer,
  Sale,
  Store,
  StoreInventory,
  SystemSettings,
  User,
} from '@/lib/types';

export function rowToStore(row: Record<string, unknown>): Store {
  return {
    id: String(row.id),
    name: String(row.name),
    location: row.location != null ? String(row.location) : undefined,
    floorPlanTables: (row.floor_plan_tables as Store['floorPlanTables']) ?? [],
    printerSettings: row.printer_settings as Store['printerSettings'],
  };
}

/** Only fields present on `data` are written — avoids wiping jsonb on partial updates. */
export function storeToRow(data: Partial<Store> & { id?: string }): Record<string, unknown> {
  const row: Record<string, unknown> = {};
  if (data.id) row.id = data.id;
  if (data.name !== undefined) row.name = data.name;
  if (data.location !== undefined) row.location = data.location ?? null;
  if (data.floorPlanTables !== undefined) row.floor_plan_tables = data.floorPlanTables;
  if (data.printerSettings !== undefined) row.printer_settings = data.printerSettings;
  return row;
}

export function rowToUser(row: Record<string, unknown>): User {
  return {
    id: String(row.id),
    fullName: String(row.full_name),
    username: String(row.username),
    password: String(row.password),
    role: row.role as User['role'],
    pin: String(row.pin ?? ''),
    isActive: Boolean(row.is_active),
    permissions: (row.permissions as User['permissions']) ?? [],
    accessibleStoreIds: (row.accessible_store_ids as string[]) ?? [],
    defaultStoreId: String(row.default_store_id ?? ''),
  };
}

export function userToRow(user: Omit<User, 'id'> & { id?: string }): Record<string, unknown> {
  return {
    ...(user.id ? { id: user.id } : {}),
    full_name: user.fullName,
    username: user.username,
    password: user.password,
    role: user.role,
    pin: user.pin ?? '',
    is_active: user.isActive,
    permissions: user.permissions,
    accessible_store_ids: user.accessibleStoreIds,
    default_store_id: user.defaultStoreId,
  };
}

export function rowToCategory(row: Record<string, unknown>): Category {
  return {
    id: String(row.id),
    name: String(row.name),
    description: String(row.description ?? ''),
    icon: String(row.icon),
  };
}

export function rowToInventoryItem(row: Record<string, unknown>): InventoryItem {
  return {
    id: String(row.id),
    name: String(row.name),
    unit: row.unit as InventoryItem['unit'],
    tracksStock: row.tracks_stock !== false,
  };
}

export function rowToStoreInventory(row: Record<string, unknown>): StoreInventory {
  return {
    id: String(row.id),
    storeId: String(row.store_id),
    inventoryItemId: String(row.inventory_item_id),
    stock: Number(row.stock),
    itemName: String(row.item_name),
    unit: row.unit as StoreInventory['unit'],
    tracksStock: row.tracks_stock !== false,
  };
}

export function rowToMenuItem(row: Record<string, unknown>): MenuItem {
  return {
    id: String(row.id),
    name: String(row.name),
    category: String(row.category),
    price: Number(row.price),
    imageUrl: String(row.image_url ?? ''),
    aiHint: String(row.ai_hint ?? ''),
    inventoryConsumption: (row.inventory_consumption as MenuItem['inventoryConsumption']) ?? [],
    baseProductId: row.base_product_id != null ? String(row.base_product_id) : undefined,
    variantName: row.variant_name != null ? String(row.variant_name) : undefined,
    configurableOptions: row.configurable_options as MenuItem['configurableOptions'],
    isPreOrder: Boolean(row.is_pre_order),
    isCustomPrice: Boolean(row.is_custom_price),
  };
}

export function menuItemToRow(item: Partial<MenuItem> & { imagePath?: string }): Record<string, unknown> {
  return {
  ...(item.id ? { id: item.id } : {}),
    name: item.name,
    category: item.category,
    price: item.price,
    image_url: item.imageUrl,
    image_path: item.imagePath ?? null,
    ai_hint: item.aiHint,
    inventory_consumption: item.inventoryConsumption ?? [],
    base_product_id: item.baseProductId ?? null,
    variant_name: item.variantName ?? null,
    configurable_options: item.configurableOptions ?? null,
    is_pre_order: item.isPreOrder ?? false,
    is_custom_price: item.isCustomPrice ?? false,
  };
}

export function rowToBaseProduct(row: Record<string, unknown>): BaseProduct {
  return {
    id: String(row.id),
    name: String(row.name),
    category: String(row.category),
    imageUrl: String(row.image_url ?? ''),
    imagePath: row.image_path != null ? String(row.image_path) : undefined,
    aiHint: String(row.ai_hint ?? ''),
    variants: [],
    availableInStoreIds: (row.available_in_store_ids as string[]) ?? [],
    blurDataURL: row.blur_data_url != null ? String(row.blur_data_url) : undefined,
  };
}

export function rowToSale(row: Record<string, unknown>): Sale {
  const sale: Sale = {
    id: String(row.id),
    storeId: String(row.store_id),
    items: (row.items as Sale['items']) ?? [],
    subtotal: Number(row.subtotal),
    discount: Number(row.discount),
    total: Number(row.total),
    paymentMethod: row.payment_method as Sale['paymentMethod'],
    referenceNumber: row.reference_number as string | null,
    customerName: row.customer_name as string | null,
    specialInstructions: row.special_instructions as string | null,
    timestamp: toDate(row.timestamp),
    createdAt: toDate(row.created_at ?? row.timestamp),
    isPreOrder: Boolean(row.is_pre_order),
    seniorDiscountDetails: row.senior_discount_details as Sale['seniorDiscountDetails'],
    phoneNumber: row.phone_number as string | null,
    pickupDate: row.pickup_date ? toDate(row.pickup_date) : null,
    amountPaid: Number(row.amount_paid),
    isPaidInFull: Boolean(row.is_paid_in_full),
    onCredit: Boolean(row.on_credit),
    regularCustomerId: row.regular_customer_id as string | null,
    status: (row.status as Sale['status']) || 'COMPLETED',
    voidedAt: row.voided_at ? toDate(row.voided_at) : null,
    voidedBy: row.voided_by as string | null,
    servedAt: row.served_at ? toDate(row.served_at) : null,
    servedBy: row.served_by as string | null,
    tableId: row.table_id as string | null,
    tableLabel: row.table_label as string | null,
    serviceType:
      row.service_type === 'dine-in' || row.service_type === 'takeout'
        ? row.service_type
        : null,
    orderNumber: typeof row.order_number === 'number' ? row.order_number : undefined,
    pickupNumber: typeof row.pickup_number === 'number' ? row.pickup_number : undefined,
  };
  return sale;
}

export function rowToPayment(row: Record<string, unknown>): Payment {
  return {
    id: String(row.id),
    customerId: String(row.customer_id),
    storeId: String(row.store_id),
    amount: Number(row.amount),
    paymentDate: toDate(row.payment_date),
    notes: row.notes != null ? String(row.notes) : undefined,
    saleId: row.sale_id != null ? String(row.sale_id) : undefined,
  };
}

function parseKitchenQueueItems(raw: unknown): KitchenQueueItemLine[] {
  if (!Array.isArray(raw)) return [];
  return raw.map((line, idx) => {
    const r = line as Record<string, unknown>;
    return {
      lineId: String(r.lineId ?? r.line_id ?? `line-${idx}`),
      name: String(r.name ?? ''),
      quantity: Number(r.quantity ?? 1),
      configuration: (r.configuration as KitchenQueueItemLine['configuration']) ?? null,
      prepared: Boolean(r.prepared),
    };
  });
}

export function rowToKitchenQueueEntry(row: Record<string, unknown>): KitchenQueueEntry {
  return {
    id: String(row.id),
    storeId: String(row.store_id),
    openOrderId: row.open_order_id as string | null,
    saleId: row.sale_id as string | null,
    orderNumber: typeof row.order_number === 'number' ? row.order_number : null,
    pickupNumber: typeof row.pickup_number === 'number' ? row.pickup_number : null,
    serviceType:
      row.service_type === 'dine-in' || row.service_type === 'takeout'
        ? row.service_type
        : null,
    cashierName: row.cashier_name as string | null,
    items: parseKitchenQueueItems(row.items),
    note: row.note as string | null,
    status: row.status === 'ready' ? 'ready' : 'pending',
    queuedAt: toDate(row.queued_at),
    readyAt: row.ready_at ? toDate(row.ready_at) : null,
  };
}

export function rowToOpenOrder(row: Record<string, unknown>): OpenOrder {
  return {
    id: String(row.id),
    storeId: String(row.store_id),
    items: (row.items as OpenOrder['items']) ?? [],
    manualDiscount: Number(row.manual_discount),
    seniorDiscountDetails: row.senior_discount_details as OpenOrder['seniorDiscountDetails'],
    subtotal: Number(row.subtotal),
    discount: Number(row.discount),
    total: Number(row.total),
    tableId: row.table_id as string | null,
    tableLabel: row.table_label as string | null,
    serviceType:
      row.service_type === 'dine-in' || row.service_type === 'takeout'
        ? row.service_type
        : null,
    note: row.note as string | null,
    orderNumber: typeof row.order_number === 'number' ? row.order_number : undefined,
    pickupNumber: typeof row.pickup_number === 'number' ? row.pickup_number : null,
    createdAt: toDate(row.created_at),
    createdByUserId: row.created_by_user_id as string | null,
    createdByName: row.created_by_name as string | null,
  };
}

export function rowToCustomer(row: Record<string, unknown>): RegularCustomer {
  return {
    id: String(row.id),
    firstName: String(row.first_name),
    lastName: String(row.last_name),
    storeCredit: (row.store_credit as Record<string, number>) ?? {},
  };
}

export function rowToExpenseCategory(row: Record<string, unknown>): ExpenseCategory {
  return { id: String(row.id), name: String(row.name) };
}

export function rowToExpense(row: Record<string, unknown>): Expense {
  return {
    id: String(row.id),
    storeId: String(row.store_id),
    date: toDate(row.date),
    description: String(row.description),
    amount: Number(row.amount),
    categoryId: String(row.category_id),
    categoryName: String(row.category_name),
    notes: row.notes != null ? String(row.notes) : undefined,
  };
}

export function rowToConsignment(row: Record<string, unknown>): ConsignmentIncome {
  return {
    id: String(row.id),
    storeId: String(row.store_id),
    date: toDate(row.date),
    description: String(row.description),
    amount: Number(row.amount),
    notes: row.notes != null ? String(row.notes) : undefined,
  };
}

export function rowToInventoryLog(row: Record<string, unknown>): InventoryLog {
  return {
    id: String(row.id),
    storeId: String(row.store_id),
    inventoryItemId: String(row.inventory_item_id),
    inventoryItemName: String(row.inventory_item_name ?? ''),
    adjustment: Number(row.adjustment),
    type: row.type as InventoryLog['type'],
    notes: String(row.notes ?? ''),
    timestamp: toDate(row.timestamp),
    unit: row.unit as InventoryLog['unit'],
  };
}

export function rowToEodReport(row: Record<string, unknown>): EodReport {
  const txs = (row.transactions as Record<string, unknown>[]) ?? [];
  return {
    id: String(row.id),
    storeId: String(row.store_id),
    date: toDate(row.date),
    totalSales: Number(row.total_sales),
    totalDiscounts: Number(row.total_discounts),
    netSales: Number(row.net_sales),
    paymentMethods: row.payment_methods as EodReport['paymentMethods'],
    totalOrders: Number(row.total_orders),
    transactions: txs.map((t) => ({
      ...t,
      timestamp: toDate(t.timestamp),
      createdAt: toDate(t.createdAt ?? t.timestamp),
      pickupDate: t.pickupDate ? toDate(t.pickupDate) : null,
    })) as EodReport['transactions'],
    settlementPayments: ((row.settlement_payments as Record<string, unknown>[]) ?? []).map((p) => ({
      ...p,
      paymentDate: toDate(p.paymentDate),
    })) as EodReport['settlementPayments'],
    expenses: ((row.expenses as Record<string, unknown>[]) ?? []).map((e) => ({
      ...e,
      date: toDate(e.date),
    })) as EodReport['expenses'],
    totalExpenses: Number(row.total_expenses),
    consignmentIncomes: ((row.consignment_incomes as Record<string, unknown>[]) ?? []).map((c) => ({
      ...c,
      date: toDate(c.date),
    })) as EodReport['consignmentIncomes'],
    totalConsignmentIncome: Number(row.total_consignment_income),
    generatedById: String(row.generated_by_id),
    generatedByName: String(row.generated_by_name),
    generatedAt: toDate(row.generated_at),
  };
}

export function rowToSystemSettings(row: Record<string, unknown>): SystemSettings {
  return {
    eodReportRecipient: row.eod_report_recipient != null ? String(row.eod_report_recipient) : undefined,
    updatedAt: row.updated_at ? toDate(row.updated_at) : undefined,
  };
}

export function saleToRpcPayload(
  sale: Omit<Sale, 'id'> & { id?: string },
  orderNumber: number,
): Record<string, unknown> {
  return {
    items: sale.items,
    subtotal: sale.subtotal,
    discount: sale.discount,
    total: sale.total,
    payment_method: sale.paymentMethod,
    reference_number: sale.referenceNumber ?? null,
    customer_name: sale.customerName ?? null,
    special_instructions: sale.specialInstructions ?? null,
    timestamp: sale.timestamp.toISOString(),
    created_at: sale.createdAt.toISOString(),
    is_pre_order: sale.isPreOrder,
    senior_discount_details: sale.seniorDiscountDetails ?? null,
    phone_number: sale.phoneNumber ?? null,
    pickup_date: sale.pickupDate?.toISOString() ?? null,
    amount_paid: sale.amountPaid,
    is_paid_in_full: sale.isPaidInFull,
    on_credit: sale.onCredit,
    regular_customer_id: sale.regularCustomerId ?? null,
    status: sale.status,
    table_id: sale.tableId ?? null,
    table_label: sale.tableLabel ?? null,
    service_type: sale.serviceType ?? null,
    order_number: orderNumber,
  };
}