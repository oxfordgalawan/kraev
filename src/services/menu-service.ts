import { getSupabase } from '@/lib/supabase/client';
import { assertNoError } from '@/lib/supabase/errors';
import { rowToMenuItem, rowToBaseProduct, menuItemToRow } from '@/lib/supabase/mappers';
import {
  uploadProductImageDataUri,
  productImagePublicUrl,
  removeProductImage,
} from '@/lib/supabase/storage';
import type {
  MenuItem,
  StoreInventory,
  BaseProduct,
  ProductVariant,
  AddProductData,
  InventoryConsumption,
} from '@/lib/types';
import { comparePosMenuDisplayOrder } from '@/lib/pos-menu-order';

const PLAUSIBLE_BLUR_DATA_URL =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mN8/+F9PQAI8wNPvd7POQAAAABJRU5ErkJggg==';

const PLACEHOLDER_IMAGE = 'https://placehold.co/300x200.png';

function newId(): string {
  return crypto.randomUUID();
}

function productAiHint(name: string, category: string): string {
  return `${category.toLowerCase()} ${name.toLowerCase().split(' ').slice(0, 1)}`;
}

function imageUrlForPath(imagePath?: string | null): string {
  return imagePath ? productImagePublicUrl(imagePath) : PLACEHOLDER_IMAGE;
}

/** Decode percent-escapes in `public/` paths so DB stores `/Chicken Sisig.png`, not `%20`. */
function decodePublicImagePath(url: string): string {
  const trimmed = url.trim();
  if (!trimmed.startsWith('/')) return trimmed;
  try {
    return decodeURI(trimmed);
  } catch {
    return trimmed;
  }
}

/** Single encode for browser/Next image `src` (never double-encode). */
function encodePublicImagePath(url: string): string {
  const trimmed = url.trim();
  if (!trimmed || !trimmed.startsWith('/')) return trimmed;
  return encodeURI(decodePublicImagePath(trimmed));
}

/** Value to persist in `image_url` for local static files. */
function imageUrlForDatabase(url: string): string {
  const trimmed = url.trim();
  if (!trimmed) return trimmed;
  if (trimmed.startsWith('/')) return decodePublicImagePath(trimmed);
  return trimmed;
}

/** Supabase storage path, or a direct `image_url` (e.g. `/Barkadahan.png` in `public/`). */
function resolveMenuImageUrl(row: Record<string, unknown>): string {
  const imagePath = row.image_path as string | undefined;
  if (imagePath) return imageUrlForPath(imagePath);
  const direct = String(row.image_url ?? '').trim();
  if (direct) {
    return direct.startsWith('/') ? encodePublicImagePath(direct) : direct;
  }
  return PLACEHOLDER_IMAGE;
}

async function getInventoryItemMap(storeId: string): Promise<Map<string, StoreInventory>> {
  const supabase = getSupabase();
  const { data, error } = await supabase.from('store_inventory').select('*').eq('store_id', storeId);
  assertNoError(error, 'getInventoryItemMap');
  const map = new Map<string, StoreInventory>();
  for (const row of data ?? []) {
    map.set(String(row.inventory_item_id), {
      id: String(row.id),
      storeId: String(row.store_id),
      inventoryItemId: String(row.inventory_item_id),
      stock: Number(row.stock),
      itemName: String(row.item_name),
      unit: row.unit as StoreInventory['unit'],
      tracksStock: row.tracks_stock !== false,
    });
  }
  return map;
}

function normalizeInventoryConsumption(row: Record<string, unknown>): InventoryConsumption[] {
  const inventoryConsumption = (row.inventory_consumption as InventoryConsumption[]) ?? [];
  if (inventoryConsumption.length) return inventoryConsumption;
  const legacyItemId = row.inventory_item_id as string | undefined;
  const legacyQty = row.quantity_consumed as number | undefined;
  if (legacyItemId && legacyQty != null) {
    return [{ inventoryItemId: legacyItemId, quantity: legacyQty }];
  }
  return [];
}

async function uploadImage(
  image: { contentType: string; dataUri: string },
  name: string,
): Promise<{ imageUrl: string; imagePath: string }> {
  const imagePath = `menu-items/${name.replace(/\s+/g, '-')}-${Date.now()}`;
  const imageUrl = await uploadProductImageDataUri(imagePath, image.dataUri, image.contentType);
  return { imageUrl, imagePath };
}

export async function getMenuItems(storeId?: string): Promise<MenuItem[]> {
  const supabase = getSupabase();
  const { data: menuRows, error } = await supabase.from('menu_items').select('*').order('name');
  assertNoError(error, 'getMenuItems');

  const baseIds = [
    ...new Set((menuRows ?? []).map((r) => r.base_product_id).filter((id): id is string => Boolean(id))),
  ];
  const baseMap = new Map<string, Record<string, unknown>>();
  if (baseIds.length) {
    const { data: baseRows, error: bpErr } = await supabase.from('base_products').select('*').in('id', baseIds);
    assertNoError(bpErr, 'getMenuItems base_products');
    for (const bp of baseRows ?? []) {
      baseMap.set(String(bp.id), bp);
    }
  }

  const inventoryItemMap = storeId ? await getInventoryItemMap(storeId) : new Map<string, StoreInventory>();

  const menuItems: MenuItem[] = [];
  for (const row of menuRows ?? []) {
    const availableInStoreIds = row.available_in_store_ids as string[] | undefined;
    if (storeId && availableInStoreIds && !availableInStoreIds.includes(storeId)) {
      continue;
    }

    const baseProductData = row.base_product_id ? baseMap.get(String(row.base_product_id)) : undefined;
    const imageUrl = baseProductData
      ? resolveMenuImageUrl(baseProductData)
      : resolveMenuImageUrl(row as Record<string, unknown>);

    const inventoryConsumption = normalizeInventoryConsumption(row);
    const firstConsumption = inventoryConsumption.length > 0 ? inventoryConsumption[0] : null;

    const displayName = baseProductData
      ? `${baseProductData.name} - ${row.variant_name}`
      : String(row.name);

    const item = rowToMenuItem({
      ...row,
      name: displayName,
      category: baseProductData ? String(baseProductData.category) : String(row.category),
      image_url: imageUrl,
      ai_hint: baseProductData?.ai_hint ?? row.ai_hint,
      inventory_consumption: inventoryConsumption,
    });

    menuItems.push({
      ...item,
      inventoryConsumption,
      inventoryItem: firstConsumption ? inventoryItemMap.get(firstConsumption.inventoryItemId) : undefined,
    });
  }

  return menuItems;
}

export async function getMenuItemsAsBaseProducts(storeId?: string): Promise<BaseProduct[]> {
  const supabase = getSupabase();
  const [{ data: baseRows, error: bpErr }, { data: menuRows, error: miErr }] = await Promise.all([
    supabase.from('base_products').select('*').order('name'),
    supabase.from('menu_items').select('*').order('name'),
  ]);
  assertNoError(bpErr, 'getMenuItemsAsBaseProducts base_products');
  assertNoError(miErr, 'getMenuItemsAsBaseProducts menu_items');

  const inventoryItemMap = storeId ? await getInventoryItemMap(storeId) : new Map<string, StoreInventory>();

  const menuItemsByBaseId = new Map<string, Record<string, unknown>[]>();
  const standaloneProducts: BaseProduct[] = [];

  for (const row of menuRows ?? []) {
    const data = row as Record<string, unknown>;
    if (data.base_product_id) {
      const baseId = String(data.base_product_id);
      if (!menuItemsByBaseId.has(baseId)) {
        menuItemsByBaseId.set(baseId, []);
      }
      menuItemsByBaseId.get(baseId)!.push(data);
    } else {
      const imageUrl = resolveMenuImageUrl(data);
      const imagePath = data.image_path as string | undefined;
      const consumption = normalizeInventoryConsumption(data);

      const variants: ProductVariant[] = [
        {
          id: String(data.id),
          name: (data.variant_name as string) || 'Default',
          price: Number(data.price),
          inventoryConsumption: consumption,
          isPreOrder: Boolean(data.is_pre_order ?? false),
          isCustomPrice: Boolean(data.is_custom_price ?? false),
          configurableOptions: data.configurable_options as ProductVariant['configurableOptions'],
          inventoryItem: consumption[0] ? inventoryItemMap.get(consumption[0].inventoryItemId) : undefined,
        },
      ];

      standaloneProducts.push({
        id: String(data.id),
        name: String(data.name),
        category: String(data.category),
        imageUrl,
        imagePath,
        aiHint: String(data.ai_hint ?? ''),
        variants,
        availableInStoreIds: (data.available_in_store_ids as string[]) ?? undefined,
        blurDataURL: PLAUSIBLE_BLUR_DATA_URL,
      });
    }
  }

  const complexProducts: BaseProduct[] = [];
  for (const bp of baseRows ?? []) {
    const bpData = bp as Record<string, unknown>;
    const availableInStoreIds = bpData.available_in_store_ids as string[] | undefined;
    if (
      storeId &&
      availableInStoreIds &&
      availableInStoreIds.length > 0 &&
      !availableInStoreIds.includes(storeId)
    ) {
      continue;
    }

    const variantsData = menuItemsByBaseId.get(String(bp.id)) ?? [];
    const variants: ProductVariant[] = variantsData.map((item) => {
      const consumption = normalizeInventoryConsumption(item);
      const inventoryItem = consumption[0] ? inventoryItemMap.get(consumption[0].inventoryItemId) : undefined;
      return {
        id: String(item.id),
        name: String(item.variant_name),
        price: Number(item.price),
        inventoryConsumption: consumption,
        isPreOrder: Boolean(item.is_pre_order ?? false),
        isCustomPrice: Boolean(item.is_custom_price ?? false),
        configurableOptions: item.configurable_options as ProductVariant['configurableOptions'],
        inventoryItem,
      };
    });

    const imageUrl = resolveMenuImageUrl(bpData);
    const product = rowToBaseProduct({ ...bpData, image_url: imageUrl });
    complexProducts.push({
      ...product,
      variants,
      blurDataURL: PLAUSIBLE_BLUR_DATA_URL,
    });
  }

  const filteredStandaloneProducts = storeId
    ? standaloneProducts.filter(
        (p) =>
          !p.availableInStoreIds ||
          p.availableInStoreIds.length === 0 ||
          p.availableInStoreIds.includes(storeId),
      )
    : standaloneProducts;

  const allProducts = [...complexProducts, ...filteredStandaloneProducts];
  allProducts.sort((a, b) => comparePosMenuDisplayOrder(a.name, b.name));
  return allProducts;
}

export async function addProduct(productData: AddProductData): Promise<BaseProduct> {
  const supabase = getSupabase();
  const isSimpleProduct = !productData.hasMultipleVariants;
  let imageInfo: { imageUrl: string; imagePath: string } | undefined;

  if (productData.image) {
    imageInfo = await uploadImage(productData.image, productData.name);
  }

  const aiHint = productAiHint(productData.name, productData.category);

  if (isSimpleProduct) {
    const variant = productData.variants[0];
    const menuItemId = newId();

    const row = {
      ...menuItemToRow({
        id: menuItemId,
        name: productData.name,
        category: productData.category,
        price: variant.price,
        isPreOrder: variant.isPreOrder ?? false,
        isCustomPrice: variant.isCustomPrice ?? false,
        aiHint,
        inventoryConsumption: variant.inventoryConsumption ?? [],
        configurableOptions: variant.configurableOptions,
        imagePath: imageInfo?.imagePath,
        imageUrl: imageUrlForDatabase(imageInfo?.imageUrl ?? PLACEHOLDER_IMAGE),
      }),
      base_product_id: null,
      variant_name: null,
      available_in_store_ids: productData.availableInStoreIds ?? [],
    };

    const { error } = await supabase.from('menu_items').insert(row);
    assertNoError(error, 'addProduct simple');

    return {
      id: menuItemId,
      name: productData.name,
      category: productData.category,
      variants: [{ ...variant, id: menuItemId }],
      imageUrl: imageInfo?.imageUrl ?? PLACEHOLDER_IMAGE,
      imagePath: imageInfo?.imagePath,
      aiHint,
      availableInStoreIds: productData.availableInStoreIds,
      blurDataURL: PLAUSIBLE_BLUR_DATA_URL,
    };
  }

  const baseProductId = newId();
  const baseRow = {
    id: baseProductId,
    name: productData.name,
    category: productData.category,
    ai_hint: aiHint,
    available_in_store_ids: productData.availableInStoreIds ?? [],
    image_path: imageInfo?.imagePath ?? null,
    image_url: imageUrlForDatabase(imageInfo?.imageUrl ?? ''),
  };
  const { error: bpErr } = await supabase.from('base_products').insert(baseRow);
  assertNoError(bpErr, 'addProduct base_product');

  const finalVariants: ProductVariant[] = [];
  for (const variant of productData.variants) {
    const variantId = newId();
    const variantRow = {
      ...menuItemToRow({
        id: variantId,
        name: `${productData.name} - ${variant.name}`,
        category: productData.category,
        price: variant.price,
        isPreOrder: variant.isPreOrder ?? false,
        isCustomPrice: variant.isCustomPrice ?? false,
        inventoryConsumption: variant.inventoryConsumption ?? [],
        configurableOptions: variant.configurableOptions,
        baseProductId,
        variantName: variant.name,
        imageUrl: '',
      }),
      base_product_id: baseProductId,
      variant_name: variant.name,
    };
    const { error: vErr } = await supabase.from('menu_items').insert(variantRow);
    assertNoError(vErr, 'addProduct variant');
    finalVariants.push({ ...variant, id: variantId });
  }

  return {
    id: baseProductId,
    name: productData.name,
    category: productData.category,
    variants: finalVariants,
    imageUrl: imageInfo?.imageUrl ?? PLACEHOLDER_IMAGE,
    imagePath: imageInfo?.imagePath,
    aiHint,
    availableInStoreIds: productData.availableInStoreIds,
    blurDataURL: PLAUSIBLE_BLUR_DATA_URL,
  };
}

export async function updateProduct(productId: string, productData: AddProductData): Promise<BaseProduct> {
  const supabase = getSupabase();
  const isUpdatingToSimple = !productData.hasMultipleVariants;

  const { data: baseProductRow, error: bpGetErr } = await supabase
    .from('base_products')
    .select('*')
    .eq('id', productId)
    .maybeSingle();
  assertNoError(bpGetErr, 'updateProduct get base_product');
  const wasComplexProduct = Boolean(baseProductRow);

  let imageInfo: { imageUrl: string; imagePath?: string } | undefined;
  let existingImageRow: Record<string, unknown> | undefined;

  if (productData.image) {
    imageInfo = await uploadImage(productData.image, productData.name);
  } else if (wasComplexProduct) {
    existingImageRow = (baseProductRow as Record<string, unknown> | null) ?? undefined;
  } else {
    const { data: oldMenuRow, error: miErr } = await supabase
      .from('menu_items')
      .select('image_path, image_url')
      .eq('id', productId)
      .maybeSingle();
    assertNoError(miErr, 'updateProduct get menu_item');
    existingImageRow = (oldMenuRow as Record<string, unknown> | null) ?? undefined;
  }

  if (wasComplexProduct) {
    const submittedVariantIds = new Set(productData.variants.map((v) => v.id));
    const { data: existingVariants, error: evErr } = await supabase
      .from('menu_items')
      .select('id')
      .eq('base_product_id', productId);
    assertNoError(evErr, 'updateProduct list variants');
    for (const row of existingVariants ?? []) {
      if (!submittedVariantIds.has(String(row.id))) {
        const { error: delErr } = await supabase.from('menu_items').delete().eq('id', row.id);
        assertNoError(delErr, 'updateProduct delete variant');
      }
    }
  }

  if (isUpdatingToSimple) {
    if (wasComplexProduct) {
      const { error: delBpErr } = await supabase.from('base_products').delete().eq('id', productId);
      assertNoError(delBpErr, 'updateProduct delete base_product');
    }

    const variant = productData.variants[0];
    const imagePath =
      imageInfo?.imagePath ?? (existingImageRow?.image_path as string | undefined);
    const imageUrlDisplay = imageInfo?.imageUrl ?? resolveMenuImageUrl(existingImageRow ?? {});

    const row = {
      ...menuItemToRow({
        id: productId,
        name: productData.name,
        category: productData.category,
        price: variant.price,
        isPreOrder: variant.isPreOrder ?? false,
        isCustomPrice: variant.isCustomPrice ?? false,
        inventoryConsumption: variant.inventoryConsumption ?? [],
        configurableOptions: variant.configurableOptions,
        imagePath,
        imageUrl: imageUrlForDatabase(imageUrlDisplay),
      }),
      base_product_id: null,
      variant_name: null,
      available_in_store_ids: productData.availableInStoreIds ?? [],
    };

    const { error: upsertErr } = await supabase.from('menu_items').upsert(row);
    assertNoError(upsertErr, 'updateProduct simple upsert');

    const { data: currentRow, error: getErr } = await supabase
      .from('menu_items')
      .select('*')
      .eq('id', productId)
      .maybeSingle();
    assertNoError(getErr, 'updateProduct simple refetch');

    const currentImagePath = currentRow?.image_path as string | undefined;
    return {
      id: productId,
      name: productData.name,
      category: productData.category,
      variants: [{ ...variant, id: productId }],
      imageUrl:
        imageInfo?.imageUrl ??
        resolveMenuImageUrl((currentRow as Record<string, unknown>) ?? {}),
      imagePath: imageInfo?.imagePath ?? currentImagePath,
      aiHint: (currentRow?.ai_hint as string) ?? productAiHint(productData.name, productData.category),
      availableInStoreIds: (currentRow?.available_in_store_ids as string[]) ?? productData.availableInStoreIds,
      blurDataURL: PLAUSIBLE_BLUR_DATA_URL,
    };
  }

  if (!wasComplexProduct) {
    const { data: oldMenuRow, error: existsErr } = await supabase
      .from('menu_items')
      .select('id')
      .eq('id', productId)
      .maybeSingle();
    assertNoError(existsErr, 'updateProduct check simple exists');
    if (!oldMenuRow) {
      console.error('Trying to convert a non-existent simple product to complex');
    }
  }

  const bpImagePath =
    imageInfo?.imagePath ?? (existingImageRow?.image_path as string | undefined);
  const bpImageUrlDisplay = imageInfo?.imageUrl ?? resolveMenuImageUrl(existingImageRow ?? {});
  const bpRow = {
    id: productId,
    name: productData.name,
    category: productData.category,
    available_in_store_ids: productData.availableInStoreIds ?? [],
    image_path: bpImagePath ?? null,
    image_url: imageUrlForDatabase(bpImageUrlDisplay),
    ai_hint: productAiHint(productData.name, productData.category),
  };
  const { error: bpUpsertErr } = await supabase.from('base_products').upsert(bpRow);
  assertNoError(bpUpsertErr, 'updateProduct base_product upsert');

  const finalVariants: ProductVariant[] = [];
  for (const variant of productData.variants) {
    const isNew = variant.id.startsWith('new_');
    const variantId = isNew ? newId() : variant.id;

    const variantRow = {
      ...menuItemToRow({
        id: variantId,
        name: `${productData.name} - ${variant.name}`,
        category: productData.category,
        price: variant.price,
        isPreOrder: variant.isPreOrder ?? false,
        isCustomPrice: variant.isCustomPrice ?? false,
        inventoryConsumption: variant.inventoryConsumption ?? [],
        configurableOptions: variant.configurableOptions,
        baseProductId: productId,
        variantName: variant.name,
        imageUrl: '',
      }),
      base_product_id: productId,
      variant_name: variant.name,
    };

    const { error: vUpsertErr } = await supabase.from('menu_items').upsert(variantRow);
    assertNoError(vUpsertErr, 'updateProduct variant upsert');
    finalVariants.push({ ...variant, id: variantId });
  }

  if (!wasComplexProduct) {
    const { data: simpleProductRow, error: spErr } = await supabase
      .from('menu_items')
      .select('id')
      .eq('id', productId)
      .maybeSingle();
    assertNoError(spErr, 'updateProduct get simple for cleanup');
    const firstVariantIsOldProduct = productData.variants[0]?.id === productId;
    if (simpleProductRow && !firstVariantIsOldProduct) {
      const { error: delErr } = await supabase.from('menu_items').delete().eq('id', productId);
      assertNoError(delErr, 'updateProduct delete old simple row');
    }
  }

  const { data: currentBp, error: refetchErr } = await supabase
    .from('base_products')
    .select('*')
    .eq('id', productId)
    .maybeSingle();
  assertNoError(refetchErr, 'updateProduct refetch base_product');

  const currentImagePath = currentBp?.image_path as string | undefined;
  return {
    id: productId,
    name: productData.name,
    category: productData.category,
    variants: finalVariants,
    imageUrl:
      imageInfo?.imageUrl ??
      resolveMenuImageUrl((currentBp as Record<string, unknown>) ?? {}),
    imagePath: imageInfo?.imagePath ?? currentImagePath,
    aiHint: (currentBp?.ai_hint as string) ?? productAiHint(productData.name, productData.category),
    availableInStoreIds: (currentBp?.available_in_store_ids as string[]) ?? productData.availableInStoreIds,
    blurDataURL: PLAUSIBLE_BLUR_DATA_URL,
  };
}

export async function deleteProduct(productId: string): Promise<void> {
  const supabase = getSupabase();

  const { data: baseProductRow, error: bpErr } = await supabase
    .from('base_products')
    .select('*')
    .eq('id', productId)
    .maybeSingle();
  assertNoError(bpErr, 'deleteProduct get base_product');

  if (baseProductRow) {
    const imagePath = baseProductRow.image_path as string | undefined;
    if (imagePath) {
      await removeProductImage(imagePath).catch(console.error);
    }

    const { data: variants, error: vListErr } = await supabase
      .from('menu_items')
      .select('id')
      .eq('base_product_id', productId);
    assertNoError(vListErr, 'deleteProduct list variants');
    for (const row of variants ?? []) {
      const { error: delErr } = await supabase.from('menu_items').delete().eq('id', row.id);
      assertNoError(delErr, 'deleteProduct delete variant');
    }

    const { error: delBpErr } = await supabase.from('base_products').delete().eq('id', productId);
    assertNoError(delBpErr, 'deleteProduct delete base_product');
    return;
  }

  const { data: menuRow, error: miErr } = await supabase
    .from('menu_items')
    .select('*')
    .eq('id', productId)
    .maybeSingle();
  assertNoError(miErr, 'deleteProduct get menu_item');

  if (menuRow) {
    const imagePath = menuRow.image_path as string | undefined;
    if (imagePath) {
      await removeProductImage(imagePath).catch(console.error);
    }
    const { error: delErr } = await supabase.from('menu_items').delete().eq('id', productId);
    assertNoError(delErr, 'deleteProduct delete menu_item');
  }
}

export async function bulkAssignProductsToStore(storeId: string): Promise<void> {
  const supabase = getSupabase();

  const { data: baseProducts, error: bpErr } = await supabase.from('base_products').select('id, available_in_store_ids');
  assertNoError(bpErr, 'bulkAssignProductsToStore base_products');

  for (const row of baseProducts ?? []) {
    const current = (row.available_in_store_ids as string[]) ?? [];
    if (current.includes(storeId)) continue;
    const { error } = await supabase
      .from('base_products')
      .update({ available_in_store_ids: [...current, storeId] })
      .eq('id', row.id);
    assertNoError(error, 'bulkAssignProductsToStore update base_product');
  }

  const { data: simpleProducts, error: spErr } = await supabase
    .from('menu_items')
    .select('id, available_in_store_ids')
    .is('base_product_id', null);
  assertNoError(spErr, 'bulkAssignProductsToStore simple products');

  for (const row of simpleProducts ?? []) {
    const current = (row.available_in_store_ids as string[]) ?? [];
    if (current.includes(storeId)) continue;
    const { error } = await supabase
      .from('menu_items')
      .update({ available_in_store_ids: [...current, storeId] })
      .eq('id', row.id);
    assertNoError(error, 'bulkAssignProductsToStore update menu_item');
  }
}