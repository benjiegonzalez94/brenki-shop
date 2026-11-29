-- =============================================================================
-- BRENKI SHOP (Manta, Ecuador) — Migración Fase 1 (Parte 2 de 2)
-- Archivo: 20261129000002_storage_and_seed.sql
-- Propósito:
--   1. Aprovisionamiento idempotente de buckets de Supabase Storage:
--      - `product-images` (público lectura, máx. 5 MB, WebP/PNG/JPEG/AVIF).
--      - `payment-proofs` (privado, máx. 5 MB, WebP/PNG/JPEG/PDF).
--   2. Políticas RLS endurecidas sobre `storage.objects` con `(SELECT auth.uid())`
--      y `(SELECT public.is_admin())`, sin políticas permisivas duplicadas por
--      rol/operación (`multiple_permissive_policies`).
--   3. Carga semilla (seed) 100% idempotente (`ON CONFLICT DO NOTHING`):
--      - Parámetros globales en `public.store_settings` (`store_info`,
--        `shipping_rates`, `tax_config`, `bank_accounts`).
--      - Marca oficial `Brenki`.
--      - Categorías iniciales (`Camisetas Oversize`, `Ropa Urbana`, `Accesorios`).
--      - Producto real inicial `Camiseta Oversize Básica Brenki` con ficha técnica
--        de cuidado ISO, tabla de medidas oversize en cm, imagen principal y sus
--        40 variantes oficiales (10 colores × 4 tallas) + kardex `inventory_logs`.
-- =============================================================================

BEGIN;

-- =============================================================================
-- SECCIÓN 1: BUCKETS DE SUPABASE STORAGE Y POLÍTICAS RLS EN `storage.objects`
-- =============================================================================

INSERT INTO storage.buckets (
  id,
  name,
  public,
  file_size_limit,
  allowed_mime_types
)
VALUES
  (
    'product-images',
    'product-images',
    true,
    5242880, -- Límite estricto de 5 MB por fotografía optimizada
    ARRAY['image/webp', 'image/png', 'image/jpeg', 'image/avif']
  ),
  (
    'payment-proofs',
    'payment-proofs',
    false,
    5242880, -- Límite estricto de 5 MB por comprobante bancario
    ARRAY['image/webp', 'image/png', 'image/jpeg', 'application/pdf']
  )
ON CONFLICT (id) DO UPDATE
  SET public = EXCLUDED.public,
      file_size_limit = EXCLUDED.file_size_limit,
      allowed_mime_types = EXCLUDED.allowed_mime_types;

-- Políticas sobre `storage.objects` unificadas por rol y comando para evitar
-- alertas `multiple_permissive_policies`, `auth_rls_initplan` y `public_bucket_allows_listing`.
--
-- Nota de seguridad sobre `product-images` (`public = true`):
--   En Supabase Storage, las URLs públicas directas (`/object/public/product-images/...`)
--   se sirven sin requerir política `SELECT` sobre `storage.objects`. No otorgar `SELECT`
--   abierto a `anon`/`authenticated` impide enumerar archivos inéditos con `.list()` y evita
--   la alerta `0025_public_bucket_allows_listing` de Supabase Security Advisor.
DROP POLICY IF EXISTS "storage_objects_select_anon" ON storage.objects;

-- 1.1 Lectura autenticada (`.list()`, `.download()`, URLs firmadas):
--   - En `product-images`: listado reservado a administradores.
--   - En `payment-proofs`: cada cliente accede solo a `<auth.uid()>/<archivo>`, o cualquier archivo si es admin.
DROP POLICY IF EXISTS "storage_objects_select_authenticated" ON storage.objects;
CREATE POLICY "storage_objects_select_authenticated"
  ON storage.objects
  FOR SELECT
  TO authenticated
  USING (
    (
      bucket_id = 'product-images'
      AND (SELECT public.is_admin())
    )
    OR (
      bucket_id = 'payment-proofs'
      AND (
        (storage.foldername(name))[1] = (SELECT auth.uid())::text
        OR (SELECT public.is_admin())
      )
    )
  );

-- 1.2 Subida (`INSERT`) autenticada:
--   - Bloquea secuencias de salto de directorio (`..`), barras iniciales o segmentos vacíos (`//`).
--   - En `product-images`: reservada exclusivamente a administradores.
--   - En `payment-proofs`: cada cliente solo puede subir dentro de `<auth.uid()>/...` (o admin por soporte).
DROP POLICY IF EXISTS "storage_objects_insert_authenticated" ON storage.objects;
CREATE POLICY "storage_objects_insert_authenticated"
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (
    name !~ '\.\.'
    AND name !~ '^/'
    AND name !~ '//'
    AND (
      (
        bucket_id = 'product-images'
        AND (SELECT public.is_admin())
      )
      OR (
        bucket_id = 'payment-proofs'
        AND (
          (storage.foldername(name))[1] = (SELECT auth.uid())::text
          OR (SELECT public.is_admin())
        )
      )
    )
  );

-- 1.3 Actualización (`UPDATE`) autenticada: solo administradores sobre `product-images`.
-- Los comprobantes de pago no son sobrescribibles por clientes una vez cargados.
DROP POLICY IF EXISTS "storage_objects_update_authenticated" ON storage.objects;
CREATE POLICY "storage_objects_update_authenticated"
  ON storage.objects
  FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'product-images'
    AND (SELECT public.is_admin())
  )
  WITH CHECK (
    bucket_id = 'product-images'
    AND (SELECT public.is_admin())
  );

-- 1.4 Eliminación (`DELETE`) autenticada: reservada exclusivamente a administradores.
DROP POLICY IF EXISTS "storage_objects_delete_authenticated" ON storage.objects;
CREATE POLICY "storage_objects_delete_authenticated"
  ON storage.objects
  FOR DELETE
  TO authenticated
  USING (
    bucket_id IN ('product-images', 'payment-proofs')
    AND (SELECT public.is_admin())
  );

-- =============================================================================
-- SECCIÓN 2: CONFIGURACIÓN INICIAL DE TIENDA (`public.store_settings`)
-- =============================================================================

-- Nota sobre `tax_config`:
--   Por defecto se inicia con `"tax_rate_percent": 0` y `"prices_include_tax": true`
--   (ideal para precios finales cerrados o régimen RIMPE Negocio Popular en Ecuador).
--   Para activar el desglose del IVA general vigente en Ecuador (15%) sin tocar código,
--   basta con editar `tax_config` desde `/admin/configuracion` estableciendo
--   `"tax_rate_percent": 15` y eligiendo si el precio de catálogo ya incluye IVA
--   (`"prices_include_tax": true`) o si debe sumarse al subtotal (`"prices_include_tax": false`).
INSERT INTO public.store_settings (
  key,
  value,
  description,
  is_public
)
VALUES
  (
    'store_info',
    '{
      "name": "Brenki",
      "city": "Manta, Manabí, Ecuador",
      "country": "Ecuador",
      "currency": "USD",
      "whatsapp": "0979612674",
      "whatsapp_international": "+593979612674",
      "instagram": "@brenki.ec",
      "instagram_url": "https://www.instagram.com/brenki.ec",
      "origin_badge": "MADE IN ECUADOR",
      "announcement_bar": {
        "enabled": true,
        "text": "Envíos desde Manta a todo el Ecuador · Envío gratis desde $60.00"
      }
    }'::jsonb,
    'Información general de identidad, contacto oficial y barra superior de anuncios de Brenki.',
    true
  ),
  (
    'shipping_rates',
    '{
      "manta": 200,
      "manabi": 400,
      "national": 600,
      "free_shipping_threshold_cents": 6000,
      "carriers": [
        "Delivery Local Manta",
        "Servientrega",
        "Tramaco Express",
        "Urbano"
      ]
    }'::jsonb,
    'Tarifas de envío expresadas en centavos USD ($2.00 Manta, $4.00 Manabí, $6.00 Nacional y envío gratis desde $60.00).',
    true
  ),
  (
    'tax_config',
    '{
      "tax_rate_percent": 0,
      "prices_include_tax": true,
      "tax_label": "IVA"
    }'::jsonb,
    'Configuración tributaria de Ecuador. Cambiar tax_rate_percent a 15 desde /admin para desglosar o sumar el 15% de IVA.',
    true
  ),
  (
    'bank_accounts',
    '{
      "instructions": "Realiza la transferencia por el total exacto del pedido y sube la captura o PDF del comprobante en el detalle de tu orden.",
      "accounts": [
        {
          "bank_name": "Banco Pichincha (Actualizar en /admin)",
          "account_type": "Cuenta de Ahorros",
          "account_number": "0000000000",
          "holder_name": "Brenki Ecuador",
          "holder_id": "1300000000001",
          "notification_email": "pagos@brenki.ec",
          "is_active": true
        }
      ]
    }'::jsonb,
    'Plantilla editable desde /admin con las cuentas bancarias oficiales de Ecuador para pagos por transferencia.',
    true
  )
ON CONFLICT (key) DO NOTHING;

-- =============================================================================
-- SECCIÓN 3: MARCA Y CATEGORÍAS INICIALES DEL CATÁLOGO
-- =============================================================================

INSERT INTO public.brands (
  name,
  slug,
  description,
  logo_url,
  is_active
)
VALUES (
  'Brenki',
  'brenki',
  'Marca ecuatoriana de ropa urbana minimalista creada en Manta, Manabí. Prendas estructuradas de uso diario confeccionadas en Ecuador.',
  '/brand/logo-wordmark-dark.webp',
  true
)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO public.categories (
  name,
  slug,
  description,
  sort_order,
  is_active
)
VALUES
  (
    'Camisetas Oversize',
    'camisetas-oversize',
    'Camisetas de corte oversize estructurado con cuello reforzado y caída limpia.',
    1,
    true
  ),
  (
    'Ropa Urbana',
    'ropa-urbana',
    'Prendas esenciales de estética streetwear minimalista para uso cotidiano.',
    2,
    true
  ),
  (
    'Accesorios',
    'accesorios',
    'Complementos urbanos y esenciales de uso diario.',
    3,
    true
  )
ON CONFLICT (slug) DO NOTHING;

-- =============================================================================
-- SECCIÓN 4: PRODUCTO REAL INICIAL, GALERÍA, 40 VARIANTES E INVENTARIO SEMILLA
-- =============================================================================

-- 4.1 Inserción del producto insignia: Camiseta Oversize Básica Brenki ($25.00 USD = 2500 centavos)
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
  'Camiseta Oversize Básica Brenki',
  'camiseta-oversize-basica-brenki',
  'Camiseta de corte oversize estructurado con hombros caídos y cuello redondo reforzado en rib que mantiene su firmeza lavado tras lavado. Confeccionada en Ecuador con tejido suave y resistente para uso urbano y costeño.',
  '80% Algodón / 20% Poliéster',
  '[
    {
      "code": "wash_30",
      "icon": "wash-30",
      "label": "Lavar a máquina máx. 30°C"
    },
    {
      "code": "no_bleach",
      "icon": "no-bleach",
      "label": "Sin blanqueador ni cloro"
    },
    {
      "code": "tumble_dry_low",
      "icon": "tumble-dry-low",
      "label": "Secadora a baja temperatura"
    },
    {
      "code": "do_not_iron",
      "icon": "do-not-iron",
      "label": "No planchar"
    }
  ]'::jsonb,
  '[
    {
      "size": "S",
      "chest_width_cm": 56,
      "length_cm": 71,
      "shoulder_cm": 54,
      "sleeve_cm": 23,
      "fit_note": "Caída amplia relajada"
    },
    {
      "size": "M",
      "chest_width_cm": 59,
      "length_cm": 74,
      "shoulder_cm": 56,
      "sleeve_cm": 24,
      "fit_note": "Corte oversize estándar"
    },
    {
      "size": "L",
      "chest_width_cm": 62,
      "length_cm": 77,
      "shoulder_cm": 58,
      "sleeve_cm": 25,
      "fit_note": "Volumen streetwear marcado"
    },
    {
      "size": "XL",
      "chest_width_cm": 65,
      "length_cm": 80,
      "shoulder_cm": 60,
      "sleeve_cm": 26,
      "fit_note": "Silueta holgada máxima"
    }
  ]'::jsonb,
  2500,
  NULL,
  true,
  true
FROM public.brands AS b
CROSS JOIN public.categories AS c
WHERE b.slug = 'brenki'
  AND c.slug = 'camisetas-oversize'
ON CONFLICT (slug) DO NOTHING;

-- 4.2 Imagen principal inicial del producto (idempotente por `product_id` + `storage_path`)
INSERT INTO public.product_images (
  product_id,
  color_name,
  storage_path,
  alt_text,
  sort_order,
  is_primary
)
SELECT
  p.id,
  NULL,
  '/brand/brenki-basics-hero.webp',
  'Camiseta Oversize Básica Brenki de confección nacional en corte urbano minimalista',
  0,
  true
FROM public.products AS p
WHERE p.slug = 'camiseta-oversize-basica-brenki'
  AND NOT EXISTS (
    SELECT 1
    FROM public.product_images AS pi
    WHERE pi.product_id = p.id
      AND pi.storage_path = '/brand/brenki-basics-hero.webp'
  );

-- 4.3 Generación idempotente de las 40 variantes oficiales (10 colores × 4 tallas)
-- con stock inicial de 10 unidades por variante y su respectivo asiento en `inventory_logs`.
WITH target_product AS (
  SELECT p.id AS product_id
  FROM public.products AS p
  WHERE p.slug = 'camiseta-oversize-basica-brenki'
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
    ('Rosa',   'ROSA',   '#F7C5C8', 8),
    ('Marino', 'MARINO', '#1D3C85', 9),
    ('Olivo',  'OLIVO',  '#6E961E', 10)
),
official_sizes (size_code, size_sort) AS (
  VALUES
    ('S',  1),
    ('M',  2),
    ('L',  3),
    ('XL', 4)
),
inserted_variants AS (
  INSERT INTO public.product_variants (
    product_id,
    sku,
    color_name,
    color_hex,
    size,
    stock_quantity,
    low_stock_threshold,
    price_override_cents,
    is_active
  )
  SELECT
    tp.product_id,
    'BRK-BAS-' || oc.color_sku_token || '-' || os.size_code,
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
INSERT INTO public.inventory_logs (
  variant_id,
  delta,
  stock_after,
  reason,
  reference_id,
  actor_id,
  notes
)
SELECT
  iv.id,
  iv.stock_quantity,
  iv.stock_quantity,
  'initial_seed',
  NULL,
  NULL,
  'Stock inicial semilla Brenki Basics (' || iv.sku || ')'
FROM inserted_variants AS iv;

COMMIT;
