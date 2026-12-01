-- =============================================================================
-- BRENKI SHOP — Actualización de Catálogo Brenki Essentials (Oversize + Standar)
-- Archivo: 20261130000005_catalog_essentials_and_measurements.sql
-- Propósito:
--   1. Agregar categoría `Camisetas Standar`.
--   2. Actualizar medidas oficiales en cm de `Camiseta Oversize Básica Brenki`
--      según `Tallas Oversize.jpg` (S: 62x75, M: 63x76, L: 64x78, XL: 68x79),
--      reemplazar color Rosa por Alga (#243015) y cargar su nueva galería WebP.
--   3. Crear el nuevo producto `Camiseta Standar Básica Brenki` (corte clásico,
--      80% Algodón / 20% Poliéster, medidas `Tallas Standar.jpg`: S: 48x68,
--      M: 50x70, L: 52x72, XL: 54x74), sus 2 imágenes y sus 40 variantes.
-- =============================================================================

BEGIN;

-- 1. Categoría Camisetas Standar y ordenamiento limpio
INSERT INTO public.categories (name, slug, description, sort_order, is_active)
VALUES (
  'Camisetas Standar',
  'camisetas-standar',
  'Camisetas de corte clásico con cuello reforzado y confección nacional 80/20.',
  2,
  true
)
ON CONFLICT (slug) DO NOTHING;

UPDATE public.categories SET sort_order = 3 WHERE slug = 'ropa-urbana';
UPDATE public.categories SET sort_order = 4 WHERE slug = 'accesorios';

-- 2. Actualizar Camiseta Oversize Básica Brenki con medidas oficiales y colección Brenki Essentials
UPDATE public.products
SET
  description = 'Colección Brenki Essentials. Camiseta de corte oversize estructurado con hombros caídos, cuello redondo reforzado en rib, detalle BRENKI en manga y sello en espalda alta. Confeccionada en Ecuador con mezcla 80% algodón y 20% poliéster.',
  size_guide = '[
    {"size": "S",  "chest_width_cm": 62, "length_cm": 75, "shoulder_cm": 56, "sleeve_cm": 23, "fit_note": "Ancho 62 cm · Largo 75 cm (Oversize)"},
    {"size": "M",  "chest_width_cm": 63, "length_cm": 76, "shoulder_cm": 57, "sleeve_cm": 24, "fit_note": "Ancho 63 cm · Largo 76 cm (Oversize)"},
    {"size": "L",  "chest_width_cm": 64, "length_cm": 78, "shoulder_cm": 58, "sleeve_cm": 25, "fit_note": "Ancho 64 cm · Largo 78 cm (Oversize)"},
    {"size": "XL", "chest_width_cm": 68, "length_cm": 79, "shoulder_cm": 60, "sleeve_cm": 26, "fit_note": "Ancho 68 cm · Largo 79 cm (Oversize)"}
  ]'::jsonb
WHERE slug = 'camiseta-oversize-basica-brenki';

-- 3. Reemplazar color Rosa por Alga (#243015) en las variantes de Oversize Básica
UPDATE public.product_variants
SET
  color_name = 'Alga',
  color_hex = '#243015',
  sku = replace(sku, 'ROSA', 'ALGA')
WHERE product_id = (SELECT id FROM public.products WHERE slug = 'camiseta-oversize-basica-brenki')
  AND color_name = 'Rosa';

-- 4. Reemplazar galería de Camiseta Oversize Básica con las fotos optimizadas nuevas
DELETE FROM public.product_images
WHERE product_id = (SELECT id FROM public.products WHERE slug = 'camiseta-oversize-basica-brenki');

INSERT INTO public.product_images (product_id, color_name, storage_path, alt_text, sort_order, is_primary)
SELECT p.id, img.color_name, img.storage_path, img.alt_text, img.sort_order, img.is_primary
FROM public.products AS p
CROSS JOIN (
  VALUES
    (NULL,     '/products/oversize-pack-hero.webp',      'Camisetas Oversize Básicas Brenki en colores blanco, beige y negro con detalle en manga', 0, true),
    ('Blanco', '/products/oversize-blanca-frente.webp',  'Camiseta Oversize Básica Brenki color Blanco — vista frontal plana',                    1, false),
    ('Blanco', '/products/oversize-blanca-espalda.webp', 'Camiseta Oversize Básica Brenki color Blanco — vista posterior con sello llama Brenki', 2, false),
    ('Blanco', '/products/oversize-blanca-percha.webp',  'Camiseta Oversize Básica Brenki color Blanco colgada en percha',                        3, false),
    (NULL,     '/products/oversize-editorial.webp',      'Camiseta Oversize Básica Brenki — presentación editorial y paleta de 10 colores',       4, false),
    (NULL,     '/products/guia-tallas-oversize.webp',    'Guía oficial de medidas en centímetros para Camisetas Oversize Brenki (S a XL)',        5, false)
) AS img(color_name, storage_path, alt_text, sort_order, is_primary)
WHERE p.slug = 'camiseta-oversize-basica-brenki';

-- 5. Insertar nuevo producto: Camiseta Standar Básica Brenki ($20.00 USD = 2000 centavos, editable en /admin)
INSERT INTO public.products (
  brand_id,
  category_id,
  name,
  slug,
  description,
  composition,
  care_instructions,
  size_guide,
  base_price_cents,
  compare_at_price_cents,
  is_featured,
  is_active
)
SELECT
  b.id,
  c.id,
  'Camiseta Standar Básica Brenki',
  'camiseta-standar-basica-brenki',
  'Colección Brenki Essentials. Camiseta de corte clásico estándar con cuello redondo reforzado que mantiene su forma lavado tras lavado. Confeccionada en Ecuador con tejido 80% algodón y 20% poliéster ideal para el uso diario.',
  '80% Algodón / 20% Poliéster',
  '[
    {"code": "wash_30", "icon": "wash-30", "label": "Lavar a máquina máx. 30°C"},
    {"code": "no_bleach", "icon": "no-bleach", "label": "Sin blanqueador ni cloro"},
    {"code": "tumble_dry_low", "icon": "tumble-dry-low", "label": "Secadora a baja temperatura"},
    {"code": "do_not_iron", "icon": "do-not-iron", "label": "No planchar"}
  ]'::jsonb,
  '[
    {"size": "S",  "chest_width_cm": 48, "length_cm": 68, "shoulder_cm": 43, "sleeve_cm": 20, "fit_note": "Ancho 48 cm · Largo 68 cm (Corte clásico)"},
    {"size": "M",  "chest_width_cm": 50, "length_cm": 70, "shoulder_cm": 45, "sleeve_cm": 21, "fit_note": "Ancho 50 cm · Largo 70 cm (Corte clásico)"},
    {"size": "L",  "chest_width_cm": 52, "length_cm": 72, "shoulder_cm": 47, "sleeve_cm": 22, "fit_note": "Ancho 52 cm · Largo 72 cm (Corte clásico)"},
    {"size": "XL", "chest_width_cm": 54, "length_cm": 74, "shoulder_cm": 49, "sleeve_cm": 23, "fit_note": "Ancho 54 cm · Largo 74 cm (Corte clásico)"}
  ]'::jsonb,
  2000,
  NULL,
  true,
  true
FROM public.brands AS b
CROSS JOIN public.categories AS c
WHERE b.slug = 'brenki'
  AND c.slug = 'camisetas-standar'
ON CONFLICT (slug) DO NOTHING;

-- 6. Imágenes de Camiseta Standar Básica Brenki
INSERT INTO public.product_images (product_id, color_name, storage_path, alt_text, sort_order, is_primary)
SELECT p.id, img.color_name, img.storage_path, img.alt_text, img.sort_order, img.is_primary
FROM public.products AS p
CROSS JOIN (
  VALUES
    (NULL, '/products/standar-editorial.webp',    'Camiseta Standar Básica Brenki de corte clásico en 10 colores y tallas S a XL', 0, true),
    (NULL, '/products/guia-tallas-standar.webp',  'Guía oficial de medidas en centímetros para Camisetas Standar Brenki (S a XL)', 1, false)
) AS img(color_name, storage_path, alt_text, sort_order, is_primary)
WHERE p.slug = 'camiseta-standar-basica-brenki'
  AND NOT EXISTS (
    SELECT 1 FROM public.product_images AS pi
    WHERE pi.product_id = p.id AND pi.storage_path = img.storage_path
  );

-- 7. 40 variantes oficiales de Camiseta Standar Básica (10 colores con Alga × 4 tallas) + inventory_logs
WITH target_product AS (
  SELECT p.id AS product_id
  FROM public.products AS p
  WHERE p.slug = 'camiseta-standar-basica-brenki'
),
official_colors (color_name, color_sku_token, color_hex, color_sort) AS (
  VALUES
    ('Negro',  'NEGRO',  '#0D0D0D', 1),
    ('Plomo',  'PLOMO',  '#6E6E6E', 2),
    ('Gris',   'GRIS',   '#E5E5E5', 3),
    ('Blanco', 'BLANCO', '#FFFFFF', 4),
    ('Beige',  'BEIGE',  '#F5E6A8', 5),
    ('Mocca',  'MOCCA',  '#C4A48F', 6),
    ('Café',   'CAFE',   '#9E725B', 7),
    ('Alga',   'ALGA',   '#243015', 8),
    ('Marino', 'MARINO', '#1D3C85', 9),
    ('Olivo',  'OLIVO',  '#6E961E', 10)
),
official_sizes (size_code, size_sort) AS (
  VALUES ('S', 1), ('M', 2), ('L', 3), ('XL', 4)
),
inserted_variants AS (
  INSERT INTO public.product_variants (
    product_id, sku, color_name, color_hex, size,
    stock_quantity, low_stock_threshold, price_override_cents, is_active
  )
  SELECT
    tp.product_id,
    'BRK-STD-' || oc.color_sku_token || '-' || os.size_code,
    oc.color_name,
    oc.color_hex,
    os.size_code,
    10,
    3,
    NULL,
    true
  FROM target_product AS tp
  CROSS JOIN official_colors AS oc
  CROSS JOIN official_sizes AS os
  ORDER BY oc.color_sort ASC, os.size_sort ASC
  ON CONFLICT DO NOTHING
  RETURNING id, sku, stock_quantity
)
INSERT INTO public.inventory_logs (variant_id, delta, stock_after, reason, reference_id, actor_id, notes)
SELECT
  iv.id,
  iv.stock_quantity,
  iv.stock_quantity,
  'initial_seed',
  NULL,
  NULL,
  'Stock inicial semilla Brenki Standar (' || iv.sku || ')'
FROM inserted_variants AS iv;

COMMIT;
