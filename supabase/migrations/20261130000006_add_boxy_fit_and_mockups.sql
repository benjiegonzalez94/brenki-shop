-- =============================================================================
-- BRENKI SHOP — Migración Catálogo: Camiseta Boxy Fit + Mockups Standar/Boxy
-- Archivo: 20261130000006_add_boxy_fit_and_mockups.sql
-- =============================================================================

BEGIN;

-- 1. Nueva categoría Camisetas Boxy Fit
INSERT INTO public.categories (name, slug, description, sort_order, is_active)
VALUES (
  'Camisetas Boxy Fit',
  'camisetas-boxy-fit',
  'Camisetas de silueta cuadrada y largo balanceado con cuello reforzado 80/20.',
  2,
  true
)
ON CONFLICT (slug) DO NOTHING;

UPDATE public.categories SET sort_order = 3 WHERE slug = 'camisetas-standar';
UPDATE public.categories SET sort_order = 4 WHERE slug = 'ropa-urbana';
UPDATE public.categories SET sort_order = 5 WHERE slug = 'accesorios';

-- 2. Nuevo producto: Camiseta Boxy Fit Básica Brenki ($23.00 USD = 2300 centavos, editable en /admin)
INSERT INTO public.products (
  brand_id, category_id, name, slug, description, composition,
  care_instructions, size_guide, base_price_cents, compare_at_price_cents,
  is_featured, is_active
)
SELECT
  b.id,
  c.id,
  'Camiseta Boxy Fit Básica Brenki',
  'camiseta-boxy-fit-basica-brenki',
  'Colección Brenki Essentials. Camiseta de corte boxy fit de hombros amplios y largo equilibrado con cuello redondo reforzado y detalle BRENKI en manga. Confeccionada en Ecuador con tejido 80% algodón y 20% poliéster.',
  '80% Algodón / 20% Poliéster',
  '[
    {"code": "wash_30", "icon": "wash-30", "label": "Lavar a máquina máx. 30°C"},
    {"code": "no_bleach", "icon": "no-bleach", "label": "Sin blanqueador ni cloro"},
    {"code": "tumble_dry_low", "icon": "tumble-dry-low", "label": "Secadora a baja temperatura"},
    {"code": "do_not_iron", "icon": "do-not-iron", "label": "No planchar"}
  ]'::jsonb,
  '[
    {"size": "S",  "chest_width_cm": 58, "length_cm": 67, "shoulder_cm": 53, "sleeve_cm": 22, "fit_note": "Silueta boxy cuadrada relajada"},
    {"size": "M",  "chest_width_cm": 60, "length_cm": 69, "shoulder_cm": 55, "sleeve_cm": 23, "fit_note": "Corte boxy fit estándar"},
    {"size": "L",  "chest_width_cm": 62, "length_cm": 71, "shoulder_cm": 57, "sleeve_cm": 24, "fit_note": "Caída boxy amplia estructurada"},
    {"size": "XL", "chest_width_cm": 65, "length_cm": 73, "shoulder_cm": 59, "sleeve_cm": 25, "fit_note": "Volumen boxy máximo"}
  ]'::jsonb,
  2300,
  NULL,
  true,
  true
FROM public.brands AS b
CROSS JOIN public.categories AS c
WHERE b.slug = 'brenki'
  AND c.slug = 'camisetas-boxy-fit'
ON CONFLICT (slug) DO NOTHING;

-- 3. Galería de Camiseta Boxy Fit Básica Brenki (editorial + 3 mockups blancos)
INSERT INTO public.product_images (product_id, color_name, storage_path, alt_text, sort_order, is_primary)
SELECT p.id, img.color_name, img.storage_path, img.alt_text, img.sort_order, img.is_primary
FROM public.products AS p
CROSS JOIN (
  VALUES
    (NULL,     '/products/boxy-editorial.webp',      'Camiseta Boxy Fit Básica Brenki Essentials en colores negro, blanco y capuchino', 0, true),
    ('Blanco', '/products/boxy-blanca-percha.webp',  'Camiseta Boxy Fit Básica Brenki color Blanco colgada en percha con etiqueta oficial', 1, false),
    ('Blanco', '/products/boxy-blanca-frente.webp',  'Camiseta Boxy Fit Básica Brenki color Blanco — vista frontal plana', 2, false),
    ('Blanco', '/products/boxy-blanca-espalda.webp', 'Camiseta Boxy Fit Básica Brenki color Blanco — vista posterior con isotipo Brenki', 3, false)
) AS img(color_name, storage_path, alt_text, sort_order, is_primary)
WHERE p.slug = 'camiseta-boxy-fit-basica-brenki'
  AND NOT EXISTS (
    SELECT 1 FROM public.product_images AS pi
    WHERE pi.product_id = p.id AND pi.storage_path = img.storage_path
  );

-- 4. 12 variantes oficiales de Camiseta Boxy Fit (Negro, Blanco, Capuchino × S, M, L, XL) + inventory_logs
WITH target_product AS (
  SELECT p.id AS product_id
  FROM public.products AS p
  WHERE p.slug = 'camiseta-boxy-fit-basica-brenki'
),
boxy_colors (color_name, color_sku_token, color_hex, color_sort) AS (
  VALUES
    ('Negro',     'NEGRO',     '#0D0D0D', 1),
    ('Blanco',    'BLANCO',    '#FFFFFF', 2),
    ('Capuchino', 'CAPUCHINO', '#C6AA91', 3)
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
    'BRK-BOX-' || oc.color_sku_token || '-' || os.size_code,
    oc.color_name,
    oc.color_hex,
    os.size_code,
    10,
    3,
    NULL,
    true
  FROM target_product AS tp
  CROSS JOIN boxy_colors AS oc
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
  'Stock inicial semilla Brenki Boxy Fit (' || iv.sku || ')'
FROM inserted_variants AS iv;

-- 5. Agregar los 3 nuevos mockups blancos a Camiseta Standar Básica Brenki
INSERT INTO public.product_images (product_id, color_name, storage_path, alt_text, sort_order, is_primary)
SELECT p.id, img.color_name, img.storage_path, img.alt_text, img.sort_order, img.is_primary
FROM public.products AS p
CROSS JOIN (
  VALUES
    ('Blanco', '/products/standar-blanca-percha.webp',  'Camiseta Standar Básica Brenki color Blanco colgada en percha con etiqueta oficial', 2, false),
    ('Blanco', '/products/standar-blanca-frente.webp',  'Camiseta Standar Básica Brenki color Blanco — vista frontal plana', 3, false),
    ('Blanco', '/products/standar-blanca-espalda.webp', 'Camiseta Standar Básica Brenki color Blanco — vista posterior con isotipo Brenki', 4, false)
) AS img(color_name, storage_path, alt_text, sort_order, is_primary)
WHERE p.slug = 'camiseta-standar-basica-brenki'
  AND NOT EXISTS (
    SELECT 1 FROM public.product_images AS pi
    WHERE pi.product_id = p.id AND pi.storage_path = img.storage_path
  );

COMMIT;
