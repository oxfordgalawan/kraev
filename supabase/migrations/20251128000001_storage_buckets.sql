-- Storage buckets for KRAEV POS (product images + branding)

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  ('product-images', 'product-images', true, 5242880, ARRAY['image/png', 'image/jpeg', 'image/webp', 'image/gif']::text[]),
  ('branding', 'branding', true, 2097152, ARRAY['image/png', 'image/jpeg', 'image/webp']::text[])
ON CONFLICT (id) DO UPDATE SET public = EXCLUDED.public;

CREATE POLICY "product_images_public_read"
ON storage.objects FOR SELECT TO public
USING (bucket_id = 'product-images');

CREATE POLICY "product_images_anon_write"
ON storage.objects FOR ALL TO anon
USING (bucket_id = 'product-images')
WITH CHECK (bucket_id = 'product-images');

CREATE POLICY "branding_public_read"
ON storage.objects FOR SELECT TO public
USING (bucket_id = 'branding');

CREATE POLICY "branding_anon_write"
ON storage.objects FOR ALL TO anon
USING (bucket_id = 'branding')
WITH CHECK (bucket_id = 'branding');