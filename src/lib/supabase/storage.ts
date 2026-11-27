import { getSupabase } from './client';

const PRODUCT_BUCKET = 'product-images';

export function productImagePublicUrl(path: string): string {
  const supabase = getSupabase();
  const { data } = supabase.storage.from(PRODUCT_BUCKET).getPublicUrl(path);
  return data.publicUrl;
}

export async function uploadProductImageDataUri(
  path: string,
  dataUri: string,
  contentType: string,
): Promise<string> {
  const supabase = getSupabase();
  const base64 = dataUri.replace(/^data:[^;]+;base64,/, '');
  const binary = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
  const { error } = await supabase.storage.from(PRODUCT_BUCKET).upload(path, binary, {
    contentType,
    upsert: true,
  });
  if (error) throw new Error(`Image upload failed: ${error.message}`);
  return productImagePublicUrl(path);
}

export async function removeProductImage(path: string): Promise<void> {
  const supabase = getSupabase();
  const { error } = await supabase.storage.from(PRODUCT_BUCKET).remove([path]);
  if (error && !error.message.includes('not found')) {
    throw new Error(`Image delete failed: ${error.message}`);
  }
}

export const PRODUCT_IMAGES_BUCKET = PRODUCT_BUCKET;