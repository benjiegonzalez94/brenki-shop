-- =============================================================================
-- BRENKI SHOP (Manta, Ecuador) — Migración Fase 1 (Parte 1 de 2)
-- Archivo: 20261129000001_initial_schema_and_rls.sql
-- Propósito:
--   1. Esquema relacional completo (15 tablas) con montos enteros en centavos
--      USD (INTEGER) y restricciones CHECK estrictas de integridad financiera.
--   2. Secuencia determinística para numeración oficial de órdenes (BRK-YYYY-NNNNNN).
--   3. Índices explícitos en el 100% de las llaves foráneas (cero warnings
--      `unindexed_foreign_keys` en Supabase Advisors) e índices de consulta.
--   4. Funciones auxiliares, triggers de seguridad/auditoría y RPCs atómicas de
--      checkout e inventario con `SET search_path = ''` y calificación explícita
--      de esquemas (cero warnings `function_search_path_mutable`).
--   5. Row Level Security (RLS) en el 100% de las tablas usando `(SELECT auth.uid())`
--      y `(SELECT public.is_admin())` (cero warnings `auth_rls_initplan`) y una
--      única política permisiva por rol/acción (cero `multiple_permissive_policies`).
--   6. Privilegios explícitos de mínimo privilegio (`REVOKE` / `GRANT`) para
--      `anon`, `authenticated` y `service_role`.
--
-- Nota sobre extensiones:
--   Se emplea `pg_catalog.gen_random_uuid()` nativo de PostgreSQL 15+, evitando
--   instalar extensiones en el esquema `public` (`extension_in_public`).
-- =============================================================================

BEGIN;

-- =============================================================================
-- SECCIÓN 1: SECUENCIAS
-- =============================================================================

-- Secuencia monotónica para generar números de pedido legibles (ej. BRK-2026-001001).
CREATE SEQUENCE IF NOT EXISTS public.order_number_seq
  START WITH 1001
  INCREMENT BY 1
  NO MINVALUE
  NO MAXVALUE
  CACHE 1;

-- =============================================================================
-- SECCIÓN 2: TABLAS DEL DOMINIO (15 TABLAS)
-- =============================================================================

-- 2.1 Perfiles extendidos vinculados 1:1 con `auth.users`.
-- El rol por defecto es siempre 'customer'; la escalada de privilegios se bloquea
-- tanto por RLS como por el trigger `prevent_profile_privilege_escalation`.
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL CHECK (pg_catalog.btrim(email) <> ''),
  full_name TEXT,
  phone TEXT,
  id_number TEXT,
  role TEXT NOT NULL DEFAULT 'customer' CHECK (role IN ('customer', 'admin')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now()
);

COMMENT ON TABLE public.profiles IS 'Perfil comercial y rol de autorización del usuario autenticado en Brenki Shop.';
COMMENT ON COLUMN public.profiles.id_number IS 'Cédula o RUC ecuatoriano opcional para comprobantes de compra.';
COMMENT ON COLUMN public.profiles.role IS 'Rol de acceso: customer (cliente) o admin (administrador de tienda).';

-- 2.2 Libreta de direcciones de entrega adaptada a la logística de Ecuador.
-- Incluye `reference` obligatoria para facilitar entregas por courier o motorizado local.
CREATE TABLE IF NOT EXISTS public.addresses (
  id UUID PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  label TEXT NOT NULL DEFAULT 'Casa' CHECK (pg_catalog.btrim(label) <> ''),
  recipient_name TEXT NOT NULL CHECK (pg_catalog.btrim(recipient_name) <> ''),
  phone TEXT NOT NULL CHECK (pg_catalog.btrim(phone) <> ''),
  province TEXT NOT NULL CHECK (pg_catalog.btrim(province) <> ''),
  city TEXT NOT NULL CHECK (pg_catalog.btrim(city) <> ''),
  street_address TEXT NOT NULL CHECK (pg_catalog.btrim(street_address) <> ''),
  reference TEXT NOT NULL CHECK (pg_catalog.btrim(reference) <> ''),
  postal_code TEXT,
  is_default BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now()
);

COMMENT ON TABLE public.addresses IS 'Direcciones de envío guardadas por cada cliente para entregas en Manta, Manabí y todo el Ecuador.';

-- 2.3 Marcas del catálogo (permite vender línea propia Brenki y marcas aliadas a futuro).
CREATE TABLE IF NOT EXISTS public.brands (
  id UUID PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  name TEXT NOT NULL CHECK (pg_catalog.btrim(name) <> ''),
  slug TEXT NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  description TEXT,
  logo_url TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now()
);

COMMENT ON TABLE public.brands IS 'Marcas disponibles en el catálogo de Brenki Shop.';

-- 2.4 Categorías jerárquicas del catálogo.
CREATE TABLE IF NOT EXISTS public.categories (
  id UUID PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  parent_id UUID REFERENCES public.categories(id) ON DELETE SET NULL,
  name TEXT NOT NULL CHECK (pg_catalog.btrim(name) <> ''),
  slug TEXT NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  description TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),
  CONSTRAINT categories_no_self_parent_check CHECK (parent_id IS NULL OR parent_id <> id)
);

COMMENT ON TABLE public.categories IS 'Categorías y subcategorías de prendas y accesorios.';

-- 2.5 Productos maestros con precios en centavos enteros USD y metadatos textiles.
CREATE TABLE IF NOT EXISTS public.products (
  id UUID PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  brand_id UUID NOT NULL REFERENCES public.brands(id) ON DELETE RESTRICT,
  category_id UUID NOT NULL REFERENCES public.categories(id) ON DELETE RESTRICT,
  name TEXT NOT NULL CHECK (pg_catalog.btrim(name) <> ''),
  slug TEXT NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  description TEXT,
  composition TEXT,
  care_instructions JSONB NOT NULL DEFAULT '[]'::jsonb CHECK (pg_catalog.jsonb_typeof(care_instructions) = 'array'),
  size_guide JSONB NOT NULL DEFAULT '[]'::jsonb CHECK (pg_catalog.jsonb_typeof(size_guide) = 'array'),
  base_price_cents INTEGER NOT NULL CHECK (base_price_cents >= 0),
  compare_at_price_cents INTEGER CHECK (compare_at_price_cents IS NULL OR compare_at_price_cents >= base_price_cents),
  is_featured BOOLEAN NOT NULL DEFAULT false,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now()
);

COMMENT ON TABLE public.products IS 'Productos base del catálogo con precios en centavos USD y ficha técnica textil.';

-- 2.6 Variantes físicas vendibles (Color × Talla) con control real de stock.
CREATE TABLE IF NOT EXISTS public.product_variants (
  id UUID PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  sku TEXT NOT NULL UNIQUE CHECK (pg_catalog.btrim(sku) <> ''),
  color_name TEXT NOT NULL CHECK (pg_catalog.btrim(color_name) <> ''),
  color_hex TEXT NOT NULL CHECK (color_hex ~ '^#[0-9A-Fa-f]{6}$'),
  size TEXT NOT NULL CHECK (size IN ('XS', 'S', 'M', 'L', 'XL', 'XXL', 'UNICA')),
  stock_quantity INTEGER NOT NULL DEFAULT 0 CHECK (stock_quantity >= 0),
  low_stock_threshold INTEGER NOT NULL DEFAULT 3 CHECK (low_stock_threshold >= 0),
  price_override_cents INTEGER CHECK (price_override_cents IS NULL OR price_override_cents >= 0),
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),
  CONSTRAINT product_variants_product_color_size_key UNIQUE (product_id, color_name, size)
);

COMMENT ON TABLE public.product_variants IS 'Inventario físico por variante (color y talla) bloqueable transaccionalmente.';

-- 2.7 Galería de imágenes asociada a un producto general o a un color específico.
CREATE TABLE IF NOT EXISTS public.product_images (
  id UUID PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  color_name TEXT,
  storage_path TEXT NOT NULL CHECK (pg_catalog.btrim(storage_path) <> ''),
  alt_text TEXT NOT NULL CHECK (pg_catalog.btrim(alt_text) <> ''),
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_primary BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now()
);

COMMENT ON TABLE public.product_images IS 'Galería visual de productos con texto alternativo obligatorio para accesibilidad WCAG 2.1 AA.';

-- 2.8 Lista de deseos (favoritos) sincronizada por cliente.
CREATE TABLE IF NOT EXISTS public.favorites (
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),
  PRIMARY KEY (user_id, product_id)
);

COMMENT ON TABLE public.favorites IS 'Productos guardados en favoritos por usuarios autenticados.';

-- 2.9 Carrito de compras persistente en servidor para clientes autenticados.
CREATE TABLE IF NOT EXISTS public.cart_items (
  id UUID PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  variant_id UUID NOT NULL REFERENCES public.product_variants(id) ON DELETE CASCADE,
  quantity INTEGER NOT NULL CHECK (quantity > 0 AND quantity <= 50),
  created_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),
  CONSTRAINT cart_items_user_variant_key UNIQUE (user_id, variant_id)
);

COMMENT ON TABLE public.cart_items IS 'Líneas activas del carrito persistente por usuario y variante.';

-- 2.10 Promociones automáticas y cupones de descuento validados en servidor.
CREATE TABLE IF NOT EXISTS public.promotions (
  id UUID PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  name TEXT NOT NULL CHECK (pg_catalog.btrim(name) <> ''),
  code TEXT UNIQUE CHECK (code IS NULL OR (pg_catalog.btrim(code) <> '' AND code = pg_catalog.upper(pg_catalog.btrim(code)))),
  description TEXT,
  discount_type TEXT NOT NULL CHECK (discount_type IN ('percentage', 'fixed_cents', 'free_shipping')),
  discount_value INTEGER NOT NULL CHECK (discount_value >= 0),
  min_order_cents INTEGER NOT NULL DEFAULT 0 CHECK (min_order_cents >= 0),
  max_uses INTEGER CHECK (max_uses IS NULL OR max_uses > 0),
  current_uses INTEGER NOT NULL DEFAULT 0 CHECK (current_uses >= 0),
  per_user_limit INTEGER NOT NULL DEFAULT 1 CHECK (per_user_limit > 0),
  starts_at TIMESTAMPTZ,
  ends_at TIMESTAMPTZ,
  applies_to_category_id UUID REFERENCES public.categories(id) ON DELETE SET NULL,
  applies_to_product_id UUID REFERENCES public.products(id) ON DELETE SET NULL,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),
  CONSTRAINT promotions_percentage_range_check CHECK (
    discount_type <> 'percentage' OR (discount_value >= 1 AND discount_value <= 100)
  ),
  CONSTRAINT promotions_fixed_positive_check CHECK (
    discount_type <> 'fixed_cents' OR discount_value > 0
  ),
  CONSTRAINT promotions_date_range_check CHECK (
    starts_at IS NULL OR ends_at IS NULL OR ends_at > starts_at
  )
);

COMMENT ON TABLE public.promotions IS 'Campañas promocionales y cupones con límites de vigencia, monto mínimo y usos.';

-- 2.11 Cabecera de órdenes de compra (nunca almacena PAN/CVV; solo referencias o rutas de comprobante).
CREATE TABLE IF NOT EXISTS public.orders (
  id UUID PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  order_number TEXT NOT NULL UNIQUE CHECK (pg_catalog.btrim(order_number) <> ''),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  status TEXT NOT NULL DEFAULT 'pending_payment' CHECK (
    status IN (
      'pending_payment',
      'awaiting_verification',
      'paid',
      'preparing',
      'shipped',
      'delivered',
      'cancelled'
    )
  ),
  payment_method TEXT NOT NULL CHECK (payment_method IN ('payphone', 'bank_transfer')),
  payment_status TEXT NOT NULL DEFAULT 'pending' CHECK (
    payment_status IN ('pending', 'in_review', 'approved', 'rejected', 'refunded')
  ),
  payment_reference TEXT,
  payment_proof_path TEXT,
  subtotal_cents INTEGER NOT NULL CHECK (subtotal_cents >= 0),
  discount_cents INTEGER NOT NULL DEFAULT 0 CHECK (discount_cents >= 0 AND discount_cents <= subtotal_cents),
  shipping_cents INTEGER NOT NULL DEFAULT 0 CHECK (shipping_cents >= 0),
  tax_cents INTEGER NOT NULL DEFAULT 0 CHECK (tax_cents >= 0),
  total_cents INTEGER NOT NULL CHECK (total_cents >= 0),
  promotion_id UUID REFERENCES public.promotions(id) ON DELETE SET NULL,
  shipping_zone TEXT NOT NULL DEFAULT 'national' CHECK (shipping_zone IN ('manta', 'manabi', 'national')),
  shipping_address_snapshot JSONB NOT NULL CHECK (pg_catalog.jsonb_typeof(shipping_address_snapshot) = 'object'),
  shipping_carrier TEXT,
  tracking_number TEXT,
  customer_notes TEXT,
  admin_notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now()
);

COMMENT ON TABLE public.orders IS 'Órdenes de compra recalculadas íntegramente en servidor en centavos enteros USD.';

-- 2.12 Detalle histórico inmutable de líneas de cada orden (snapshots de nombre, variante y precio).
CREATE TABLE IF NOT EXISTS public.order_items (
  id UUID PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE RESTRICT,
  variant_id UUID NOT NULL REFERENCES public.product_variants(id) ON DELETE RESTRICT,
  product_name_snapshot TEXT NOT NULL CHECK (pg_catalog.btrim(product_name_snapshot) <> ''),
  variant_snapshot JSONB NOT NULL CHECK (pg_catalog.jsonb_typeof(variant_snapshot) = 'object'),
  unit_price_cents INTEGER NOT NULL CHECK (unit_price_cents >= 0),
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  line_total_cents INTEGER NOT NULL CHECK (line_total_cents >= 0 AND line_total_cents = unit_price_cents * quantity),
  created_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now()
);

COMMENT ON TABLE public.order_items IS 'Líneas inmutables de cada pedido con instantánea del producto y precio cobrado.';

-- 2.13 Kardex / bitácora inmutable de movimientos de inventario.
CREATE TABLE IF NOT EXISTS public.inventory_logs (
  id UUID PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  variant_id UUID NOT NULL REFERENCES public.product_variants(id) ON DELETE CASCADE,
  delta INTEGER NOT NULL CHECK (delta <> 0),
  stock_after INTEGER NOT NULL CHECK (stock_after >= 0),
  reason TEXT NOT NULL CHECK (
    reason IN ('order_placed', 'order_cancelled', 'admin_restock', 'admin_adjustment', 'initial_seed')
  ),
  reference_id UUID,
  actor_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now()
);

COMMENT ON TABLE public.inventory_logs IS 'Historial inmutable de entradas, salidas y ajustes de stock por variante.';

-- 2.14 Parámetros globales de configuración administrables desde `/admin/configuracion`.
CREATE TABLE IF NOT EXISTS public.store_settings (
  key TEXT PRIMARY KEY CHECK (pg_catalog.btrim(key) <> ''),
  value JSONB NOT NULL,
  description TEXT,
  is_public BOOLEAN NOT NULL DEFAULT false,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now()
);

COMMENT ON TABLE public.store_settings IS 'Configuración dinámica de tienda (envíos, IVA, cuentas bancarias, contacto).';

-- 2.15 Bitácora de auditoría administrativa y eventos sensibles de seguridad.
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id UUID PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  actor_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  action TEXT NOT NULL CHECK (pg_catalog.btrim(action) <> ''),
  entity_type TEXT NOT NULL CHECK (pg_catalog.btrim(entity_type) <> ''),
  entity_id TEXT,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb CHECK (pg_catalog.jsonb_typeof(metadata) = 'object'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now()
);

COMMENT ON TABLE public.audit_logs IS 'Registro inmutable de acciones administrativas para trazabilidad y auditoría.';

-- =============================================================================
-- SECCIÓN 3: ÍNDICES EN EL 100% DE LLAVES FORÁNEAS + CONSULTAS FRECUENTES
-- =============================================================================
-- Nota para Supabase Performance Advisor (`unindexed_foreign_keys`):
-- Toda columna FK cuenta con un índice B-tree explícito sin predicado parcial.
-- `profiles.id` ya cuenta con el índice único de su llave primaria `(id)`.

CREATE INDEX IF NOT EXISTS idx_addresses_user_id
  ON public.addresses (user_id);

CREATE INDEX IF NOT EXISTS idx_categories_parent_id
  ON public.categories (parent_id);

CREATE INDEX IF NOT EXISTS idx_products_brand_id
  ON public.products (brand_id);

CREATE INDEX IF NOT EXISTS idx_products_category_id
  ON public.products (category_id);

CREATE INDEX IF NOT EXISTS idx_product_variants_product_id
  ON public.product_variants (product_id);

CREATE INDEX IF NOT EXISTS idx_product_images_product_id
  ON public.product_images (product_id);

CREATE INDEX IF NOT EXISTS idx_favorites_user_id
  ON public.favorites (user_id);

CREATE INDEX IF NOT EXISTS idx_favorites_product_id
  ON public.favorites (product_id);

CREATE INDEX IF NOT EXISTS idx_cart_items_user_id
  ON public.cart_items (user_id);

CREATE INDEX IF NOT EXISTS idx_cart_items_variant_id
  ON public.cart_items (variant_id);

CREATE INDEX IF NOT EXISTS idx_promotions_applies_to_category_id
  ON public.promotions (applies_to_category_id);

CREATE INDEX IF NOT EXISTS idx_promotions_applies_to_product_id
  ON public.promotions (applies_to_product_id);

CREATE INDEX IF NOT EXISTS idx_orders_user_id
  ON public.orders (user_id);

CREATE INDEX IF NOT EXISTS idx_orders_promotion_id
  ON public.orders (promotion_id);

CREATE INDEX IF NOT EXISTS idx_order_items_order_id
  ON public.order_items (order_id);

CREATE INDEX IF NOT EXISTS idx_order_items_product_id
  ON public.order_items (product_id);

CREATE INDEX IF NOT EXISTS idx_order_items_variant_id
  ON public.order_items (variant_id);

CREATE INDEX IF NOT EXISTS idx_inventory_logs_variant_id
  ON public.inventory_logs (variant_id);

CREATE INDEX IF NOT EXISTS idx_inventory_logs_actor_id
  ON public.inventory_logs (actor_id);

CREATE INDEX IF NOT EXISTS idx_audit_logs_actor_id
  ON public.audit_logs (actor_id);

-- Índices compuestos adicionales para acelerar vitrina pública y panel de pedidos.
CREATE INDEX IF NOT EXISTS idx_products_active_featured_created
  ON public.products (is_active, is_featured, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_orders_status_created_at
  ON public.orders (status, created_at DESC);

-- =============================================================================
-- SECCIÓN 4: FUNCIONES AUXILIARES Y TRIGGERS DE INTEGRIDAD / SEGURIDAD
-- =============================================================================

-- 4.1 Verificador central de rol administrador.
-- Se define `SECURITY DEFINER` con `SET search_path = ''` para evitar recursión
-- infinita al evaluarse dentro de políticas RLS sobre `public.profiles`.
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles AS p
    WHERE p.id = auth.uid()
      AND p.role = 'admin'
  );
$$;

COMMENT ON FUNCTION public.is_admin() IS 'Retorna true únicamente si el usuario autenticado actual posee rol admin en public.profiles.';

-- 4.2 Actualización automática de marca temporal `updated_at`.
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at := pg_catalog.now();
  RETURN NEW;
END;
$$;

COMMENT ON FUNCTION public.set_updated_at() IS 'Actualiza automáticamente la columna updated_at antes de cada UPDATE.';

-- 4.3 Normalización de códigos promocionales (mayúsculas y sin espacios laterales).
CREATE OR REPLACE FUNCTION public.normalize_promotion_fields()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  IF NEW.code IS NOT NULL THEN
    NEW.code := NULLIF(pg_catalog.upper(pg_catalog.btrim(NEW.code)), '');
  END IF;
  RETURN NEW;
END;
$$;

COMMENT ON FUNCTION public.normalize_promotion_fields() IS 'Normaliza códigos de cupón a mayúsculas sin espacios para búsquedas exactas indexadas.';

-- 4.4 Creación automática de perfil en `public.profiles` tras registro en `auth.users`.
-- Seguridad: ignora cualquier intento de inyectar `role = 'admin'` desde `raw_user_meta_data`
-- asignando estrictamente `role = 'customer'`.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  INSERT INTO public.profiles (
    id,
    email,
    full_name,
    phone,
    role
  )
  VALUES (
    NEW.id,
    COALESCE(NULLIF(pg_catalog.btrim(NEW.email), ''), NEW.id::text || '@usuarios.brenki.local'),
    NULLIF(pg_catalog.btrim(NEW.raw_user_meta_data->>'full_name'), ''),
    NULLIF(pg_catalog.btrim(NEW.raw_user_meta_data->>'phone'), ''),
    'customer'
  )
  ON CONFLICT (id) DO UPDATE
    SET email = EXCLUDED.email,
        full_name = COALESCE(public.profiles.full_name, EXCLUDED.full_name),
        updated_at = pg_catalog.now();

  RETURN NEW;
END;
$$;

COMMENT ON FUNCTION public.handle_new_user() IS 'Sincroniza nuevos registros de auth.users hacia public.profiles forzando siempre rol customer.';

-- 4.5 Prevención de escalada de privilegios y adulteración de identidad en `public.profiles`.
-- Bloquea cualquier cambio de `id`, `created_at`, `email` (por clientes) y `role` (salvo
-- administrador verificado, `service_role` o sesión administrativa directa de propietario).
CREATE OR REPLACE FUNCTION public.prevent_profile_privilege_escalation()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  IF NEW.id IS DISTINCT FROM OLD.id THEN
    RAISE EXCEPTION 'No está permitido modificar el identificador del perfil.'
      USING ERRCODE = '42501';
  END IF;

  IF NEW.created_at IS DISTINCT FROM OLD.created_at THEN
    RAISE EXCEPTION 'No está permitido modificar la fecha de creación del perfil.'
      USING ERRCODE = '42501';
  END IF;

  IF NEW.email IS DISTINCT FROM OLD.email THEN
    IF CURRENT_USER IN ('anon', 'authenticated')
       AND NOT COALESCE((SELECT public.is_admin()), false)
    THEN
      RAISE EXCEPTION 'El correo electrónico del perfil solo puede actualizarse mediante el flujo de verificación de cuenta.'
        USING ERRCODE = '42501';
    END IF;
  END IF;

  IF NEW.role IS DISTINCT FROM OLD.role THEN
    IF NOT (
      COALESCE((SELECT public.is_admin()), false)
      OR COALESCE(auth.role(), '') = 'service_role'
      OR (
        CURRENT_USER IN ('postgres', 'supabase_admin', 'service_role')
        AND SESSION_USER IN ('postgres', 'supabase_admin')
        AND COALESCE(auth.role(), '') NOT IN ('anon', 'authenticated')
      )
    ) THEN
      RAISE EXCEPTION 'No autorizado para modificar el rol de usuario.'
        USING ERRCODE = '42501';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

COMMENT ON FUNCTION public.prevent_profile_privilege_escalation() IS 'Impide que un cliente eleve su propio rol a admin o suplante email/created_at mediante UPDATE directo.';

-- Registro idempotente de triggers `set_updated_at` en las 10 tablas con `updated_at`.
DROP TRIGGER IF EXISTS trg_profiles_set_updated_at ON public.profiles;
CREATE TRIGGER trg_profiles_set_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_addresses_set_updated_at ON public.addresses;
CREATE TRIGGER trg_addresses_set_updated_at
  BEFORE UPDATE ON public.addresses
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_brands_set_updated_at ON public.brands;
CREATE TRIGGER trg_brands_set_updated_at
  BEFORE UPDATE ON public.brands
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_categories_set_updated_at ON public.categories;
CREATE TRIGGER trg_categories_set_updated_at
  BEFORE UPDATE ON public.categories
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_products_set_updated_at ON public.products;
CREATE TRIGGER trg_products_set_updated_at
  BEFORE UPDATE ON public.products
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_product_variants_set_updated_at ON public.product_variants;
CREATE TRIGGER trg_product_variants_set_updated_at
  BEFORE UPDATE ON public.product_variants
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_cart_items_set_updated_at ON public.cart_items;
CREATE TRIGGER trg_cart_items_set_updated_at
  BEFORE UPDATE ON public.cart_items
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_promotions_set_updated_at ON public.promotions;
CREATE TRIGGER trg_promotions_set_updated_at
  BEFORE UPDATE ON public.promotions
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_orders_set_updated_at ON public.orders;
CREATE TRIGGER trg_orders_set_updated_at
  BEFORE UPDATE ON public.orders
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_store_settings_set_updated_at ON public.store_settings;
CREATE TRIGGER trg_store_settings_set_updated_at
  BEFORE UPDATE ON public.store_settings
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- Trigger de normalización de códigos promocionales.
DROP TRIGGER IF EXISTS trg_promotions_normalize_fields ON public.promotions;
CREATE TRIGGER trg_promotions_normalize_fields
  BEFORE INSERT OR UPDATE ON public.promotions
  FOR EACH ROW
  EXECUTE FUNCTION public.normalize_promotion_fields();

-- Trigger anti-escalada de privilegios en `public.profiles`.
DROP TRIGGER IF EXISTS trg_profiles_prevent_privilege_escalation ON public.profiles;
CREATE TRIGGER trg_profiles_prevent_privilege_escalation
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_profile_privilege_escalation();

-- Trigger en `auth.users` para crear perfil automáticamente al registrarse.
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();

-- Trigger en `auth.users` para sincronizar cambios de correo verificados hacia `public.profiles`.
DROP TRIGGER IF EXISTS on_auth_user_updated ON auth.users;
CREATE TRIGGER on_auth_user_updated
  AFTER UPDATE OF email ON auth.users
  FOR EACH ROW
  WHEN (OLD.email IS DISTINCT FROM NEW.email)
  EXECUTE FUNCTION public.handle_new_user();

-- =============================================================================
-- SECCIÓN 5: RPCs TRANSACCIONALES ATÓMICAS DE PEDIDOS E INVENTARIO
-- =============================================================================

-- 5.1 Creación atómica de orden de compra (`create_order_atomic`).
-- Garantías de seguridad y consistencia:
--   1. Exige sesión autenticada (`auth.uid() IS NOT NULL`).
--   2. Consolida cantidades por variante y bloquea filas de `product_variants`
--      en orden determinístico ascendente (`ORDER BY v.id ASC FOR UPDATE`) para
--      impedir tanto sobreventa por concurrencia como interbloqueos (deadlocks).
--   3. Recalcula 100% de precios, descuentos, envío e IVA desde la base de datos
--      en centavos enteros USD (jamás confía en montos enviados por el cliente).
--   4. Bloquea el cupón `FOR UPDATE` para impedir redenciones simultáneas que
--      excedan `max_uses` o `per_user_limit`.
--   5. Descuenta stock, inserta `orders`, `order_items` e `inventory_logs`,
--      incrementa `current_uses` del cupón y limpia `cart_items` en una sola transacción.
CREATE OR REPLACE FUNCTION public.create_order_atomic(
  p_items JSONB,
  p_shipping_zone TEXT,
  p_shipping_address JSONB,
  p_payment_method TEXT,
  p_coupon_code TEXT DEFAULT NULL,
  p_customer_notes TEXT DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id UUID;
  v_raw_elem JSONB;
  v_requested_variants_count INTEGER := 0;
  v_locked_variants_count INTEGER := 0;
  v_row RECORD;
  v_subtotal_cents INTEGER := 0;
  v_eligible_subtotal_cents INTEGER := 0;
  v_unit_price_cents INTEGER := 0;
  v_line_total_cents INTEGER := 0;
  v_normalized_coupon TEXT;
  v_promo RECORD;
  v_promotion_id UUID := NULL;
  v_user_coupon_uses INTEGER := 0;
  v_discount_cents INTEGER := 0;
  v_is_free_shipping_promo BOOLEAN := false;
  v_shipping_settings JSONB;
  v_tax_settings JSONB;
  v_default_zone_shipping INTEGER;
  v_zone_rate_cents INTEGER;
  v_free_shipping_threshold_cents INTEGER;
  v_shipping_cents INTEGER := 0;
  v_tax_rate_percent NUMERIC := 0;
  v_prices_include_tax BOOLEAN := true;
  v_net_merchandise_cents INTEGER := 0;
  v_taxable_base_cents INTEGER := 0;
  v_tax_cents INTEGER := 0;
  v_total_cents INTEGER := 0;
  v_seq_val BIGINT;
  v_seq_str TEXT;
  v_order_number TEXT;
  v_order_id UUID;
  v_new_stock INTEGER;
BEGIN
  -- 1. Autenticación obligatoria del comprador
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Debes iniciar sesión para completar tu compra.'
      USING ERRCODE = '28000';
  END IF;

  -- Bloquea la fila del perfil (FOR NO KEY UPDATE) para serializar compras simultáneas
  -- de la misma cuenta (previene órdenes duplicadas por doble clic y carreras en per_user_limit).
  PERFORM pf.id
  FROM public.profiles AS pf
  WHERE pf.id = v_user_id
  FOR NO KEY UPDATE OF pf;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Tu perfil de cliente no se encuentra activo.'
      USING ERRCODE = 'P0002';
  END IF;

  -- 2. Validación estricta de parámetros de entrada
  IF p_payment_method IS NULL OR p_payment_method NOT IN ('payphone', 'bank_transfer') THEN
    RAISE EXCEPTION 'El método de pago seleccionado no es válido.'
      USING ERRCODE = '22023';
  END IF;

  IF p_shipping_zone IS NULL OR p_shipping_zone NOT IN ('manta', 'manabi', 'national') THEN
    RAISE EXCEPTION 'La zona de envío seleccionada no es válida.'
      USING ERRCODE = '22023';
  END IF;

  IF p_shipping_address IS NULL
     OR pg_catalog.jsonb_typeof(p_shipping_address) <> 'object'
     OR COALESCE(pg_catalog.btrim(p_shipping_address->>'recipient_name'), '') = ''
     OR COALESCE(pg_catalog.btrim(p_shipping_address->>'phone'), '') = ''
     OR COALESCE(pg_catalog.btrim(p_shipping_address->>'province'), '') = ''
     OR COALESCE(pg_catalog.btrim(p_shipping_address->>'city'), '') = ''
     OR COALESCE(pg_catalog.btrim(p_shipping_address->>'street_address'), '') = ''
     OR COALESCE(pg_catalog.btrim(p_shipping_address->>'reference'), '') = ''
  THEN
    RAISE EXCEPTION 'La dirección de envío debe incluir destinatario, teléfono, provincia, ciudad, calle y referencia.'
      USING ERRCODE = '22023';
  END IF;

  IF p_items IS NULL
     OR pg_catalog.jsonb_typeof(p_items) <> 'array'
     OR pg_catalog.jsonb_array_length(p_items) < 1
     OR pg_catalog.jsonb_array_length(p_items) > 50
  THEN
    RAISE EXCEPTION 'El carrito debe contener entre 1 y 50 líneas de productos.'
      USING ERRCODE = '22023';
  END IF;

  FOR v_raw_elem IN
    SELECT elem FROM pg_catalog.jsonb_array_elements(p_items) AS elem
  LOOP
    IF pg_catalog.jsonb_typeof(v_raw_elem) <> 'object'
       OR COALESCE(pg_catalog.jsonb_typeof(v_raw_elem->'variant_id'), '') <> 'string'
       OR COALESCE(pg_catalog.jsonb_typeof(v_raw_elem->'quantity'), '') <> 'number'
       OR (v_raw_elem->>'variant_id') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
       OR (v_raw_elem->>'quantity') !~ '^[0-9]{1,2}$'
    THEN
      RAISE EXCEPTION 'El formato de los artículos enviados al checkout no es válido.'
        USING ERRCODE = '22023';
    END IF;

    IF (v_raw_elem->>'quantity')::integer < 1 OR (v_raw_elem->>'quantity')::integer > 50 THEN
      RAISE EXCEPTION 'La cantidad por variante debe estar entre 1 y 50 unidades.'
        USING ERRCODE = '22023';
    END IF;
  END LOOP;

  -- 3. Bloqueo determinístico de filas en `product_variants` (ORDER BY v.id ASC)
  -- Previene deadlocks cuando dos compradores adquieren las mismas variantes en distinto orden.
  SELECT COUNT(*)
  INTO v_requested_variants_count
  FROM (
    SELECT DISTINCT (elem->>'variant_id')::uuid AS variant_id
    FROM pg_catalog.jsonb_array_elements(p_items) AS elem
  ) AS req;

  SELECT COUNT(*)
  INTO v_locked_variants_count
  FROM (
    SELECT v.id
    FROM public.product_variants AS v
    WHERE v.id IN (
      SELECT (elem->>'variant_id')::uuid
      FROM pg_catalog.jsonb_array_elements(p_items) AS elem
    )
    ORDER BY v.id ASC
    FOR UPDATE OF v
  ) AS locked_rows;

  IF v_locked_variants_count <> v_requested_variants_count THEN
    RAISE EXCEPTION 'Uno o más productos seleccionados ya no existen en el catálogo.'
      USING ERRCODE = 'P0002';
  END IF;

  -- 4. Validación de disponibilidad, estado activo y cálculo del subtotal oficial
  FOR v_row IN
    WITH consolidated_items AS (
      SELECT
        (elem->>'variant_id')::uuid AS variant_id,
        SUM((elem->>'quantity')::integer)::integer AS quantity
      FROM pg_catalog.jsonb_array_elements(p_items) AS elem
      GROUP BY (elem->>'variant_id')::uuid
    )
    SELECT
      ci.variant_id,
      ci.quantity,
      v.stock_quantity,
      v.price_override_cents,
      v.is_active AS variant_is_active,
      v.sku,
      v.color_name,
      v.color_hex,
      v.size,
      p.id AS product_id,
      p.name AS product_name,
      p.slug AS product_slug,
      p.category_id,
      p.base_price_cents,
      p.is_active AS product_is_active,
      b.is_active AS brand_is_active,
      c.is_active AS category_is_active
    FROM consolidated_items AS ci
    INNER JOIN public.product_variants AS v ON v.id = ci.variant_id
    INNER JOIN public.products AS p ON p.id = v.product_id
    INNER JOIN public.brands AS b ON b.id = p.brand_id
    INNER JOIN public.categories AS c ON c.id = p.category_id
    ORDER BY ci.variant_id ASC
  LOOP
    IF v_row.quantity > 50 THEN
      RAISE EXCEPTION 'La cantidad máxima permitida por variante es de 50 unidades.'
        USING ERRCODE = '22023';
    END IF;

    IF NOT (
      v_row.variant_is_active
      AND v_row.product_is_active
      AND v_row.brand_is_active
      AND v_row.category_is_active
    ) THEN
      RAISE EXCEPTION 'El artículo "%" (% - %) ya no se encuentra disponible para la venta.',
        v_row.product_name, v_row.color_name, v_row.size
        USING ERRCODE = 'P0001';
    END IF;

    IF v_row.stock_quantity < v_row.quantity THEN
      RAISE EXCEPTION 'Stock insuficiente para "%" (% - %). Unidades disponibles: %.',
        v_row.product_name, v_row.color_name, v_row.size, v_row.stock_quantity
        USING ERRCODE = 'P0001';
    END IF;

    v_unit_price_cents := COALESCE(v_row.price_override_cents, v_row.base_price_cents);
    v_line_total_cents := v_unit_price_cents * v_row.quantity;
    v_subtotal_cents := v_subtotal_cents + v_line_total_cents;
  END LOOP;

  -- 5. Validación atómica de cupón promocional (si fue proporcionado)
  v_normalized_coupon := NULLIF(pg_catalog.upper(pg_catalog.btrim(COALESCE(p_coupon_code, ''))), '');

  IF v_normalized_coupon IS NOT NULL THEN
    -- Bloquea la fila de la promoción para serializar usos concurrentes del mismo cupón
    SELECT
      pr.id,
      pr.discount_type,
      pr.discount_value,
      pr.min_order_cents,
      pr.max_uses,
      pr.current_uses,
      pr.per_user_limit,
      pr.starts_at,
      pr.ends_at,
      pr.applies_to_category_id,
      pr.applies_to_product_id,
      pr.is_active
    INTO v_promo
    FROM public.promotions AS pr
    WHERE pr.code = v_normalized_coupon
    FOR UPDATE OF pr;

    IF NOT FOUND OR NOT v_promo.is_active THEN
      RAISE EXCEPTION 'El código de cupón ingresado no es válido o no está activo.'
        USING ERRCODE = 'P0001';
    END IF;

    IF v_promo.starts_at IS NOT NULL AND pg_catalog.now() < v_promo.starts_at THEN
      RAISE EXCEPTION 'Este cupón aún no se encuentra vigente.'
        USING ERRCODE = 'P0001';
    END IF;

    IF v_promo.ends_at IS NOT NULL AND pg_catalog.now() > v_promo.ends_at THEN
      RAISE EXCEPTION 'Este cupón ha expirado.'
        USING ERRCODE = 'P0001';
    END IF;

    IF v_promo.max_uses IS NOT NULL AND v_promo.current_uses >= v_promo.max_uses THEN
      RAISE EXCEPTION 'Este cupón ha alcanzado su límite máximo de canjes disponibles.'
        USING ERRCODE = 'P0001';
    END IF;

    SELECT COUNT(*)::integer
    INTO v_user_coupon_uses
    FROM public.orders AS o
    WHERE o.user_id = v_user_id
      AND o.promotion_id = v_promo.id
      AND o.status <> 'cancelled';

    IF v_user_coupon_uses >= v_promo.per_user_limit THEN
      RAISE EXCEPTION 'Ya alcanzaste el límite de uso permitido para este cupón en tu cuenta.'
        USING ERRCODE = 'P0001';
    END IF;

    IF v_subtotal_cents < v_promo.min_order_cents THEN
      RAISE EXCEPTION 'Tu pedido no alcanza el monto mínimo requerido para aplicar este cupón.'
        USING ERRCODE = 'P0001';
    END IF;

    -- Calcula el subtotal elegible según alcance por categoría o producto
    WITH consolidated_items AS (
      SELECT
        (elem->>'variant_id')::uuid AS variant_id,
        SUM((elem->>'quantity')::integer)::integer AS quantity
      FROM pg_catalog.jsonb_array_elements(p_items) AS elem
      GROUP BY (elem->>'variant_id')::uuid
    )
    SELECT COALESCE(
      SUM(COALESCE(v.price_override_cents, p.base_price_cents) * ci.quantity),
      0
    )::integer
    INTO v_eligible_subtotal_cents
    FROM consolidated_items AS ci
    INNER JOIN public.product_variants AS v ON v.id = ci.variant_id
    INNER JOIN public.products AS p ON p.id = v.product_id
    WHERE (v_promo.applies_to_category_id IS NULL OR p.category_id = v_promo.applies_to_category_id)
      AND (v_promo.applies_to_product_id IS NULL OR p.id = v_promo.applies_to_product_id);

    IF v_eligible_subtotal_cents <= 0 THEN
      RAISE EXCEPTION 'Este cupón no aplica a ninguno de los productos seleccionados.'
        USING ERRCODE = 'P0001';
    END IF;

    v_promotion_id := v_promo.id;

    IF v_promo.discount_type = 'free_shipping' THEN
      v_discount_cents := 0;
      v_is_free_shipping_promo := true;
    ELSIF v_promo.discount_type = 'percentage' THEN
      v_discount_cents := LEAST(
        v_eligible_subtotal_cents,
        GREATEST(
          0,
          pg_catalog.round((v_eligible_subtotal_cents::numeric * v_promo.discount_value::numeric) / 100)::integer
        )
      );
    ELSIF v_promo.discount_type = 'fixed_cents' THEN
      v_discount_cents := LEAST(v_eligible_subtotal_cents, v_promo.discount_value);
    END IF;
  END IF;

  -- 6. Lectura de tarifas de envío e impuestos desde `public.store_settings`
  SELECT s.value
  INTO v_shipping_settings
  FROM public.store_settings AS s
  WHERE s.key = 'shipping_rates';

  v_default_zone_shipping := CASE p_shipping_zone
    WHEN 'manta' THEN 200
    WHEN 'manabi' THEN 400
    ELSE 600
  END;

  IF v_shipping_settings IS NOT NULL
     AND COALESCE(pg_catalog.jsonb_typeof(v_shipping_settings->p_shipping_zone), '') = 'number'
  THEN
    v_zone_rate_cents := GREATEST(0, pg_catalog.round((v_shipping_settings->>p_shipping_zone)::numeric)::integer);
  ELSE
    v_zone_rate_cents := v_default_zone_shipping;
  END IF;

  IF v_shipping_settings IS NOT NULL
     AND COALESCE(pg_catalog.jsonb_typeof(v_shipping_settings->'free_shipping_threshold_cents'), '') = 'number'
  THEN
    v_free_shipping_threshold_cents := pg_catalog.round((v_shipping_settings->>'free_shipping_threshold_cents')::numeric)::integer;
  ELSE
    v_free_shipping_threshold_cents := NULL;
  END IF;

  v_net_merchandise_cents := v_subtotal_cents - v_discount_cents;

  IF v_is_free_shipping_promo THEN
    v_shipping_cents := 0;
  ELSIF v_free_shipping_threshold_cents IS NOT NULL
    AND v_free_shipping_threshold_cents > 0
    AND v_net_merchandise_cents >= v_free_shipping_threshold_cents
  THEN
    v_shipping_cents := 0;
  ELSE
    v_shipping_cents := v_zone_rate_cents;
  END IF;

  SELECT s.value
  INTO v_tax_settings
  FROM public.store_settings AS s
  WHERE s.key = 'tax_config';

  IF v_tax_settings IS NOT NULL
     AND COALESCE(pg_catalog.jsonb_typeof(v_tax_settings->'tax_rate_percent'), '') = 'number'
  THEN
    v_tax_rate_percent := (v_tax_settings->>'tax_rate_percent')::numeric;
  ELSE
    v_tax_rate_percent := 0;
  END IF;

  IF v_tax_rate_percent < 0 OR v_tax_rate_percent > 100 THEN
    RAISE EXCEPTION 'La configuración de impuestos de la tienda no es válida.'
      USING ERRCODE = '22023';
  END IF;

  IF v_tax_settings IS NOT NULL
     AND COALESCE(pg_catalog.jsonb_typeof(v_tax_settings->'prices_include_tax'), '') = 'boolean'
  THEN
    v_prices_include_tax := (v_tax_settings->>'prices_include_tax')::boolean;
  ELSE
    v_prices_include_tax := true;
  END IF;

  -- Mantiene paridad matemática exacta con `calculateOrderTotals` en `src/lib/utils/currency.ts`
  IF v_tax_rate_percent = 0 THEN
    v_taxable_base_cents := v_net_merchandise_cents;
    v_tax_cents := 0;
    v_total_cents := v_net_merchandise_cents + v_shipping_cents;
  ELSIF v_prices_include_tax THEN
    v_taxable_base_cents := pg_catalog.round(
      (v_net_merchandise_cents::numeric * 100) / (100 + v_tax_rate_percent)
    )::integer;
    v_tax_cents := v_net_merchandise_cents - v_taxable_base_cents;
    v_total_cents := v_net_merchandise_cents + v_shipping_cents;
  ELSE
    v_taxable_base_cents := v_net_merchandise_cents;
    v_tax_cents := pg_catalog.round(
      (v_taxable_base_cents::numeric * v_tax_rate_percent) / 100
    )::integer;
    v_total_cents := v_taxable_base_cents + v_tax_cents + v_shipping_cents;
  END IF;

  -- 7. Generación segura de número de orden en zona horaria de Ecuador (`BRK-YYYY-NNNNNN`)
  v_seq_val := pg_catalog.nextval('public.order_number_seq');
  v_seq_str := CASE
    WHEN pg_catalog.length(v_seq_val::text) < 6 THEN pg_catalog.lpad(v_seq_val::text, 6, '0')
    ELSE v_seq_val::text
  END;
  v_order_number := 'BRK-'
    || pg_catalog.to_char(pg_catalog.now() AT TIME ZONE 'America/Guayaquil', 'YYYY')
    || '-'
    || v_seq_str;

  -- 8. Inserción de cabecera de orden
  INSERT INTO public.orders (
    order_number,
    user_id,
    status,
    payment_method,
    payment_status,
    subtotal_cents,
    discount_cents,
    shipping_cents,
    tax_cents,
    total_cents,
    promotion_id,
    shipping_zone,
    shipping_address_snapshot,
    customer_notes
  )
  VALUES (
    v_order_number,
    v_user_id,
    'pending_payment',
    p_payment_method,
    'pending',
    v_subtotal_cents,
    v_discount_cents,
    v_shipping_cents,
    v_tax_cents,
    v_total_cents,
    v_promotion_id,
    p_shipping_zone,
    p_shipping_address,
    NULLIF(pg_catalog.btrim(COALESCE(p_customer_notes, '')), '')
  )
  RETURNING id INTO v_order_id;

  -- 9. Descuento de stock, inserción de `order_items` y trazabilidad en `inventory_logs`
  FOR v_row IN
    WITH consolidated_items AS (
      SELECT
        (elem->>'variant_id')::uuid AS variant_id,
        SUM((elem->>'quantity')::integer)::integer AS quantity
      FROM pg_catalog.jsonb_array_elements(p_items) AS elem
      GROUP BY (elem->>'variant_id')::uuid
    )
    SELECT
      ci.variant_id,
      ci.quantity,
      v.sku,
      v.color_name,
      v.color_hex,
      v.size,
      v.price_override_cents,
      p.id AS product_id,
      p.name AS product_name,
      p.slug AS product_slug,
      p.base_price_cents
    FROM consolidated_items AS ci
    INNER JOIN public.product_variants AS v ON v.id = ci.variant_id
    INNER JOIN public.products AS p ON p.id = v.product_id
    ORDER BY ci.variant_id ASC
  LOOP
    v_unit_price_cents := COALESCE(v_row.price_override_cents, v_row.base_price_cents);
    v_line_total_cents := v_unit_price_cents * v_row.quantity;

    UPDATE public.product_variants AS pv
    SET stock_quantity = pv.stock_quantity - v_row.quantity
    WHERE pv.id = v_row.variant_id
    RETURNING pv.stock_quantity INTO v_new_stock;

    INSERT INTO public.order_items (
      order_id,
      product_id,
      variant_id,
      product_name_snapshot,
      variant_snapshot,
      unit_price_cents,
      quantity,
      line_total_cents
    )
    VALUES (
      v_order_id,
      v_row.product_id,
      v_row.variant_id,
      v_row.product_name,
      pg_catalog.jsonb_build_object(
        'sku', v_row.sku,
        'color_name', v_row.color_name,
        'color_hex', v_row.color_hex,
        'size', v_row.size,
        'product_slug', v_row.product_slug
      ),
      v_unit_price_cents,
      v_row.quantity,
      v_line_total_cents
    );

    INSERT INTO public.inventory_logs (
      variant_id,
      delta,
      stock_after,
      reason,
      reference_id,
      actor_id,
      notes
    )
    VALUES (
      v_row.variant_id,
      -v_row.quantity,
      v_new_stock,
      'order_placed',
      v_order_id,
      v_user_id,
      'Reserva de inventario por pedido ' || v_order_number
    );
  END LOOP;

  -- 10. Incremento de contador de uso del cupón si se aplicó promoción
  IF v_promotion_id IS NOT NULL THEN
    UPDATE public.promotions AS pr
    SET current_uses = pr.current_uses + 1
    WHERE pr.id = v_promotion_id;
  END IF;

  -- 11. Limpieza automática de las variantes compradas en el carrito del cliente
  DELETE FROM public.cart_items AS ci
  WHERE ci.user_id = v_user_id
    AND ci.variant_id IN (
      SELECT (elem->>'variant_id')::uuid
      FROM pg_catalog.jsonb_array_elements(p_items) AS elem
    );

  RETURN v_order_id;
END;
$$;

COMMENT ON FUNCTION public.create_order_atomic(JSONB, TEXT, JSONB, TEXT, TEXT, TEXT) IS
  'Crea un pedido de forma atómica recalculando precios, cupones, envío e IVA en servidor y bloqueando stock en orden determinístico.';

-- 5.2 Cancelación atómica de orden y reposición trazable de stock (`cancel_order_and_restore_stock`).
-- Autorización:
--   - Administrador (`public.is_admin()`) o `service_role`: puede cancelar cualquier orden
--     que no haya sido ya enviada (`shipped`), entregada (`delivered`) o cancelada (`cancelled`).
--   - Cliente dueño del pedido: puede cancelar únicamente si sigue en `pending_payment`.
CREATE OR REPLACE FUNCTION public.cancel_order_and_restore_stock(
  p_order_id UUID,
  p_reason TEXT DEFAULT NULL
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_actor_id UUID;
  v_is_admin BOOLEAN := false;
  v_is_service_role BOOLEAN := false;
  v_order RECORD;
  v_item RECORD;
  v_new_stock INTEGER;
  v_clean_reason TEXT;
BEGIN
  v_actor_id := auth.uid();
  v_is_service_role := (COALESCE(auth.role(), '') = 'service_role');
  v_is_admin := COALESCE((SELECT public.is_admin()), false);

  IF v_actor_id IS NULL AND NOT v_is_service_role THEN
    RAISE EXCEPTION 'Debes iniciar sesión para realizar esta operación.'
      USING ERRCODE = '28000';
  END IF;

  IF p_order_id IS NULL THEN
    RAISE EXCEPTION 'El identificador del pedido es obligatorio.'
      USING ERRCODE = '22023';
  END IF;

  -- Bloqueo exclusivo de la orden para evitar doble reposición de stock por llamadas simultáneas
  SELECT
    o.id,
    o.order_number,
    o.user_id,
    o.status,
    o.promotion_id,
    o.admin_notes
  INTO v_order
  FROM public.orders AS o
  WHERE o.id = p_order_id
  FOR UPDATE OF o;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'El pedido solicitado no existe.'
      USING ERRCODE = 'P0002';
  END IF;

  -- Verificación de permisos según rol y estado actual de la orden
  IF NOT (v_is_admin OR v_is_service_role) THEN
    IF v_order.user_id <> v_actor_id THEN
      RAISE EXCEPTION 'No tienes permisos para cancelar este pedido.'
        USING ERRCODE = '42501';
    END IF;

    IF v_order.status <> 'pending_payment' THEN
      RAISE EXCEPTION 'Solo puedes cancelar directamente pedidos con pago pendiente. Contáctanos por WhatsApp para recibir asistencia.'
        USING ERRCODE = '42501';
    END IF;
  END IF;

  IF v_order.status = 'cancelled' THEN
    RAISE EXCEPTION 'Este pedido ya fue cancelado anteriormente.'
      USING ERRCODE = 'P0001';
  END IF;

  IF v_order.status IN ('shipped', 'delivered') THEN
    RAISE EXCEPTION 'No se puede cancelar un pedido que ya fue enviado o entregado.'
      USING ERRCODE = 'P0001';
  END IF;

  v_clean_reason := NULLIF(pg_catalog.btrim(COALESCE(p_reason, '')), '');

  -- Bloquea las variantes involucradas en orden ascendente de UUID para prevenir deadlocks
  PERFORM v.id
  FROM public.product_variants AS v
  WHERE v.id IN (
    SELECT oi.variant_id
    FROM public.order_items AS oi
    WHERE oi.order_id = p_order_id
  )
  ORDER BY v.id ASC
  FOR UPDATE OF v;

  -- Restaura el inventario línea por línea en orden determinístico y registra en `inventory_logs`
  FOR v_item IN
    SELECT
      oi.variant_id,
      SUM(oi.quantity)::integer AS total_quantity
    FROM public.order_items AS oi
    WHERE oi.order_id = p_order_id
    GROUP BY oi.variant_id
    ORDER BY oi.variant_id ASC
  LOOP
    UPDATE public.product_variants AS pv
    SET stock_quantity = pv.stock_quantity + v_item.total_quantity
    WHERE pv.id = v_item.variant_id
    RETURNING pv.stock_quantity INTO v_new_stock;

    INSERT INTO public.inventory_logs (
      variant_id,
      delta,
      stock_after,
      reason,
      reference_id,
      actor_id,
      notes
    )
    VALUES (
      v_item.variant_id,
      v_item.total_quantity,
      v_new_stock,
      'order_cancelled',
      p_order_id,
      v_actor_id,
      COALESCE(
        v_clean_reason,
        'Reposición automática por cancelación de pedido ' || v_order.order_number
      )
    );
  END LOOP;

  -- Libera el cupo del cupón promocional si la orden tenía uno asociado
  IF v_order.promotion_id IS NOT NULL THEN
    UPDATE public.promotions AS pr
    SET current_uses = GREATEST(0, pr.current_uses - 1)
    WHERE pr.id = v_order.promotion_id;
  END IF;

  -- Actualiza el estado del pedido a `cancelled` y rechaza revisión de pago pendiente si existía
  UPDATE public.orders AS o
  SET status = 'cancelled',
      payment_status = CASE
        WHEN o.payment_status = 'in_review' THEN 'rejected'
        ELSE o.payment_status
      END,
      admin_notes = CASE
        WHEN (v_is_admin OR v_is_service_role) AND v_clean_reason IS NOT NULL THEN
          CASE
            WHEN o.admin_notes IS NULL OR pg_catalog.btrim(o.admin_notes) = '' THEN
              '[Cancelación]: ' || v_clean_reason
            ELSE
              o.admin_notes || E'\n[Cancelación]: ' || v_clean_reason
          END
        ELSE o.admin_notes
      END
  WHERE o.id = p_order_id;

  -- Registra trazabilidad en `audit_logs` cuando la cancelación es administrativa o de sistema
  IF v_is_admin OR v_is_service_role THEN
    INSERT INTO public.audit_logs (
      actor_id,
      action,
      entity_type,
      entity_id,
      metadata
    )
    VALUES (
      v_actor_id,
      'order_cancelled',
      'order',
      p_order_id::text,
      pg_catalog.jsonb_build_object(
        'order_number', v_order.order_number,
        'previous_status', v_order.status,
        'reason', v_clean_reason
      )
    );
  END IF;
END;
$$;

COMMENT ON FUNCTION public.cancel_order_and_restore_stock(UUID, TEXT) IS
  'Cancela un pedido elegible bajo bloqueo transaccional y restaura el stock de cada variante con trazabilidad en inventory_logs.';

-- 5.3 Ajuste administrativo atómico de stock (`adjust_variant_stock`).
-- Permite que el panel `/admin/stock` incremente o descuente inventario sin otorgar
-- privilegios de escritura directa sobre `inventory_logs` ni `audit_logs` a clientes.
CREATE OR REPLACE FUNCTION public.adjust_variant_stock(
  p_variant_id UUID,
  p_delta INTEGER,
  p_reason TEXT DEFAULT 'admin_adjustment',
  p_notes TEXT DEFAULT NULL
)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_actor_id UUID;
  v_current_stock INTEGER;
  v_new_stock INTEGER;
  v_sku TEXT;
BEGIN
  v_actor_id := auth.uid();

  IF NOT COALESCE((SELECT public.is_admin()), false)
     AND COALESCE(auth.role(), '') <> 'service_role'
  THEN
    RAISE EXCEPTION 'No autorizado para realizar ajustes de inventario.'
      USING ERRCODE = '42501';
  END IF;

  IF p_variant_id IS NULL OR p_delta IS NULL OR p_delta = 0 THEN
    RAISE EXCEPTION 'Debes especificar una variante válida y una variación distinta de cero.'
      USING ERRCODE = '22023';
  END IF;

  IF p_reason IS NULL OR p_reason NOT IN ('admin_restock', 'admin_adjustment') THEN
    RAISE EXCEPTION 'El motivo del ajuste manual debe ser admin_restock o admin_adjustment.'
      USING ERRCODE = '22023';
  END IF;

  SELECT pv.stock_quantity, pv.sku
  INTO v_current_stock, v_sku
  FROM public.product_variants AS pv
  WHERE pv.id = p_variant_id
  FOR UPDATE OF pv;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'La variante indicada no existe.'
      USING ERRCODE = 'P0002';
  END IF;

  v_new_stock := v_current_stock + p_delta;

  IF v_new_stock < 0 THEN
    RAISE EXCEPTION 'El ajuste dejaría el stock en negativo (% unidades actuales).' , v_current_stock
      USING ERRCODE = '22023';
  END IF;

  UPDATE public.product_variants AS pv
  SET stock_quantity = v_new_stock
  WHERE pv.id = p_variant_id;

  INSERT INTO public.inventory_logs (
    variant_id,
    delta,
    stock_after,
    reason,
    actor_id,
    notes
  )
  VALUES (
    p_variant_id,
    p_delta,
    v_new_stock,
    p_reason,
    v_actor_id,
    NULLIF(pg_catalog.btrim(COALESCE(p_notes, '')), '')
  );

  INSERT INTO public.audit_logs (
    actor_id,
    action,
    entity_type,
    entity_id,
    metadata
  )
  VALUES (
    v_actor_id,
    p_reason,
    'product_variant',
    p_variant_id::text,
    pg_catalog.jsonb_build_object(
      'sku', v_sku,
      'previous_stock', v_current_stock,
      'delta', p_delta,
      'stock_after', v_new_stock,
      'notes', NULLIF(pg_catalog.btrim(COALESCE(p_notes, '')), '')
    )
  );

  RETURN v_new_stock;
END;
$$;

COMMENT ON FUNCTION public.adjust_variant_stock(UUID, INTEGER, TEXT, TEXT) IS
  'Realiza ajustes o reposiciones manuales de stock desde administración registrando inventory_logs y audit_logs de forma atómica.';

-- =============================================================================
-- SECCIÓN 6: ROW LEVEL SECURITY (RLS) EN EL 100% DE LAS 15 TABLAS
-- =============================================================================
-- Reglas aplicadas para 0 warnings en Supabase Advisors:
--   1. Toda llamada a `auth.uid()` y `public.is_admin()` se envuelve en `(SELECT ...)`
--      para ejecutarse como InitPlan único por consulta (`auth_rls_initplan`).
--   2. Cero uso de `FOR ALL` y máximo 1 política permisiva por combinación
--      `(tabla, rol, comando)` (`multiple_permissive_policies`).

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.addresses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.brands ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_variants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_images ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.favorites ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cart_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.promotions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.store_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- -----------------------------------------------------------------------------
-- 6.1 Políticas de `public.profiles`
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS "profiles_select_authenticated" ON public.profiles;
CREATE POLICY "profiles_select_authenticated"
  ON public.profiles
  FOR SELECT
  TO authenticated
  USING (
    id = (SELECT auth.uid())
    OR (SELECT public.is_admin())
  );

DROP POLICY IF EXISTS "profiles_insert_authenticated" ON public.profiles;
CREATE POLICY "profiles_insert_authenticated"
  ON public.profiles
  FOR INSERT
  TO authenticated
  WITH CHECK (
    id = (SELECT auth.uid())
    AND role = 'customer'
  );

DROP POLICY IF EXISTS "profiles_update_authenticated" ON public.profiles;
CREATE POLICY "profiles_update_authenticated"
  ON public.profiles
  FOR UPDATE
  TO authenticated
  USING (
    id = (SELECT auth.uid())
    OR (SELECT public.is_admin())
  )
  WITH CHECK (
    (id = (SELECT auth.uid()) AND role = 'customer')
    OR (SELECT public.is_admin())
  );

DROP POLICY IF EXISTS "profiles_delete_authenticated" ON public.profiles;
CREATE POLICY "profiles_delete_authenticated"
  ON public.profiles
  FOR DELETE
  TO authenticated
  USING ((SELECT public.is_admin()));

-- -----------------------------------------------------------------------------
-- 6.2 Políticas de `public.addresses`
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS "addresses_select_authenticated" ON public.addresses;
CREATE POLICY "addresses_select_authenticated"
  ON public.addresses
  FOR SELECT
  TO authenticated
  USING (
    user_id = (SELECT auth.uid())
    OR (SELECT public.is_admin())
  );

DROP POLICY IF EXISTS "addresses_insert_authenticated" ON public.addresses;
CREATE POLICY "addresses_insert_authenticated"
  ON public.addresses
  FOR INSERT
  TO authenticated
  WITH CHECK (
    user_id = (SELECT auth.uid())
    OR (SELECT public.is_admin())
  );

DROP POLICY IF EXISTS "addresses_update_authenticated" ON public.addresses;
CREATE POLICY "addresses_update_authenticated"
  ON public.addresses
  FOR UPDATE
  TO authenticated
  USING (
    user_id = (SELECT auth.uid())
    OR (SELECT public.is_admin())
  )
  WITH CHECK (
    user_id = (SELECT auth.uid())
    OR (SELECT public.is_admin())
  );

DROP POLICY IF EXISTS "addresses_delete_authenticated" ON public.addresses;
CREATE POLICY "addresses_delete_authenticated"
  ON public.addresses
  FOR DELETE
  TO authenticated
  USING (
    user_id = (SELECT auth.uid())
    OR (SELECT public.is_admin())
  );

-- -----------------------------------------------------------------------------
-- 6.3 Políticas de `public.brands`
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS "brands_select_anon" ON public.brands;
CREATE POLICY "brands_select_anon"
  ON public.brands
  FOR SELECT
  TO anon
  USING (is_active = true);

DROP POLICY IF EXISTS "brands_select_authenticated" ON public.brands;
CREATE POLICY "brands_select_authenticated"
  ON public.brands
  FOR SELECT
  TO authenticated
  USING (
    is_active = true
    OR (SELECT public.is_admin())
  );

DROP POLICY IF EXISTS "brands_insert_authenticated" ON public.brands;
CREATE POLICY "brands_insert_authenticated"
  ON public.brands
  FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT public.is_admin()));

DROP POLICY IF EXISTS "brands_update_authenticated" ON public.brands;
CREATE POLICY "brands_update_authenticated"
  ON public.brands
  FOR UPDATE
  TO authenticated
  USING ((SELECT public.is_admin()))
  WITH CHECK ((SELECT public.is_admin()));

DROP POLICY IF EXISTS "brands_delete_authenticated" ON public.brands;
CREATE POLICY "brands_delete_authenticated"
  ON public.brands
  FOR DELETE
  TO authenticated
  USING ((SELECT public.is_admin()));

-- -----------------------------------------------------------------------------
-- 6.4 Políticas de `public.categories`
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS "categories_select_anon" ON public.categories;
CREATE POLICY "categories_select_anon"
  ON public.categories
  FOR SELECT
  TO anon
  USING (is_active = true);

DROP POLICY IF EXISTS "categories_select_authenticated" ON public.categories;
CREATE POLICY "categories_select_authenticated"
  ON public.categories
  FOR SELECT
  TO authenticated
  USING (
    is_active = true
    OR (SELECT public.is_admin())
  );

DROP POLICY IF EXISTS "categories_insert_authenticated" ON public.categories;
CREATE POLICY "categories_insert_authenticated"
  ON public.categories
  FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT public.is_admin()));

DROP POLICY IF EXISTS "categories_update_authenticated" ON public.categories;
CREATE POLICY "categories_update_authenticated"
  ON public.categories
  FOR UPDATE
  TO authenticated
  USING ((SELECT public.is_admin()))
  WITH CHECK ((SELECT public.is_admin()));

DROP POLICY IF EXISTS "categories_delete_authenticated" ON public.categories;
CREATE POLICY "categories_delete_authenticated"
  ON public.categories
  FOR DELETE
  TO authenticated
  USING ((SELECT public.is_admin()));

-- -----------------------------------------------------------------------------
-- 6.5 Políticas de `public.products`
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS "products_select_anon" ON public.products;
CREATE POLICY "products_select_anon"
  ON public.products
  FOR SELECT
  TO anon
  USING (is_active = true);

DROP POLICY IF EXISTS "products_select_authenticated" ON public.products;
CREATE POLICY "products_select_authenticated"
  ON public.products
  FOR SELECT
  TO authenticated
  USING (
    is_active = true
    OR (SELECT public.is_admin())
  );

DROP POLICY IF EXISTS "products_insert_authenticated" ON public.products;
CREATE POLICY "products_insert_authenticated"
  ON public.products
  FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT public.is_admin()));

DROP POLICY IF EXISTS "products_update_authenticated" ON public.products;
CREATE POLICY "products_update_authenticated"
  ON public.products
  FOR UPDATE
  TO authenticated
  USING ((SELECT public.is_admin()))
  WITH CHECK ((SELECT public.is_admin()));

DROP POLICY IF EXISTS "products_delete_authenticated" ON public.products;
CREATE POLICY "products_delete_authenticated"
  ON public.products
  FOR DELETE
  TO authenticated
  USING ((SELECT public.is_admin()));

-- -----------------------------------------------------------------------------
-- 6.6 Políticas de `public.product_variants`
-- Solo expone públicamente variantes activas cuyo producto padre también esté activo.
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS "product_variants_select_anon" ON public.product_variants;
CREATE POLICY "product_variants_select_anon"
  ON public.product_variants
  FOR SELECT
  TO anon
  USING (
    is_active = true
    AND EXISTS (
      SELECT 1
      FROM public.products AS p
      WHERE p.id = product_variants.product_id
        AND p.is_active = true
    )
  );

DROP POLICY IF EXISTS "product_variants_select_authenticated" ON public.product_variants;
CREATE POLICY "product_variants_select_authenticated"
  ON public.product_variants
  FOR SELECT
  TO authenticated
  USING (
    (
      is_active = true
      AND EXISTS (
        SELECT 1
        FROM public.products AS p
        WHERE p.id = product_variants.product_id
          AND p.is_active = true
      )
    )
    OR (SELECT public.is_admin())
  );

DROP POLICY IF EXISTS "product_variants_insert_authenticated" ON public.product_variants;
CREATE POLICY "product_variants_insert_authenticated"
  ON public.product_variants
  FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT public.is_admin()));

DROP POLICY IF EXISTS "product_variants_update_authenticated" ON public.product_variants;
CREATE POLICY "product_variants_update_authenticated"
  ON public.product_variants
  FOR UPDATE
  TO authenticated
  USING ((SELECT public.is_admin()))
  WITH CHECK ((SELECT public.is_admin()));

DROP POLICY IF EXISTS "product_variants_delete_authenticated" ON public.product_variants;
CREATE POLICY "product_variants_delete_authenticated"
  ON public.product_variants
  FOR DELETE
  TO authenticated
  USING ((SELECT public.is_admin()));

-- -----------------------------------------------------------------------------
-- 6.7 Políticas de `public.product_images`
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS "product_images_select_anon" ON public.product_images;
CREATE POLICY "product_images_select_anon"
  ON public.product_images
  FOR SELECT
  TO anon
  USING (
    EXISTS (
      SELECT 1
      FROM public.products AS p
      WHERE p.id = product_images.product_id
        AND p.is_active = true
    )
  );

DROP POLICY IF EXISTS "product_images_select_authenticated" ON public.product_images;
CREATE POLICY "product_images_select_authenticated"
  ON public.product_images
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.products AS p
      WHERE p.id = product_images.product_id
        AND p.is_active = true
    )
    OR (SELECT public.is_admin())
  );

DROP POLICY IF EXISTS "product_images_insert_authenticated" ON public.product_images;
CREATE POLICY "product_images_insert_authenticated"
  ON public.product_images
  FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT public.is_admin()));

DROP POLICY IF EXISTS "product_images_update_authenticated" ON public.product_images;
CREATE POLICY "product_images_update_authenticated"
  ON public.product_images
  FOR UPDATE
  TO authenticated
  USING ((SELECT public.is_admin()))
  WITH CHECK ((SELECT public.is_admin()));

DROP POLICY IF EXISTS "product_images_delete_authenticated" ON public.product_images;
CREATE POLICY "product_images_delete_authenticated"
  ON public.product_images
  FOR DELETE
  TO authenticated
  USING ((SELECT public.is_admin()));

-- -----------------------------------------------------------------------------
-- 6.8 Políticas de `public.favorites`
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS "favorites_select_authenticated" ON public.favorites;
CREATE POLICY "favorites_select_authenticated"
  ON public.favorites
  FOR SELECT
  TO authenticated
  USING (
    user_id = (SELECT auth.uid())
    OR (SELECT public.is_admin())
  );

DROP POLICY IF EXISTS "favorites_insert_authenticated" ON public.favorites;
CREATE POLICY "favorites_insert_authenticated"
  ON public.favorites
  FOR INSERT
  TO authenticated
  WITH CHECK (user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS "favorites_delete_authenticated" ON public.favorites;
CREATE POLICY "favorites_delete_authenticated"
  ON public.favorites
  FOR DELETE
  TO authenticated
  USING (
    user_id = (SELECT auth.uid())
    OR (SELECT public.is_admin())
  );

-- -----------------------------------------------------------------------------
-- 6.9 Políticas de `public.cart_items`
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS "cart_items_select_authenticated" ON public.cart_items;
CREATE POLICY "cart_items_select_authenticated"
  ON public.cart_items
  FOR SELECT
  TO authenticated
  USING (user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS "cart_items_insert_authenticated" ON public.cart_items;
CREATE POLICY "cart_items_insert_authenticated"
  ON public.cart_items
  FOR INSERT
  TO authenticated
  WITH CHECK (user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS "cart_items_update_authenticated" ON public.cart_items;
CREATE POLICY "cart_items_update_authenticated"
  ON public.cart_items
  FOR UPDATE
  TO authenticated
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS "cart_items_delete_authenticated" ON public.cart_items;
CREATE POLICY "cart_items_delete_authenticated"
  ON public.cart_items
  FOR DELETE
  TO authenticated
  USING (user_id = (SELECT auth.uid()));

-- -----------------------------------------------------------------------------
-- 6.10 Políticas de `public.promotions`
-- Seguridad OWASP contra enumeración de cupones:
-- Los visitantes solo pueden listar campañas automáticas públicas (`code IS NULL`).
-- Los cupones con código secreto jamás quedan expuestos a `SELECT *` público y se
-- validan exclusivamente en servidor / `create_order_atomic`.
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS "promotions_select_anon" ON public.promotions;
CREATE POLICY "promotions_select_anon"
  ON public.promotions
  FOR SELECT
  TO anon
  USING (
    is_active = true
    AND code IS NULL
    AND (starts_at IS NULL OR starts_at <= pg_catalog.now())
    AND (ends_at IS NULL OR ends_at >= pg_catalog.now())
  );

DROP POLICY IF EXISTS "promotions_select_authenticated" ON public.promotions;
CREATE POLICY "promotions_select_authenticated"
  ON public.promotions
  FOR SELECT
  TO authenticated
  USING (
    (
      is_active = true
      AND code IS NULL
      AND (starts_at IS NULL OR starts_at <= pg_catalog.now())
      AND (ends_at IS NULL OR ends_at >= pg_catalog.now())
    )
    OR (SELECT public.is_admin())
  );

DROP POLICY IF EXISTS "promotions_insert_authenticated" ON public.promotions;
CREATE POLICY "promotions_insert_authenticated"
  ON public.promotions
  FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT public.is_admin()));

DROP POLICY IF EXISTS "promotions_update_authenticated" ON public.promotions;
CREATE POLICY "promotions_update_authenticated"
  ON public.promotions
  FOR UPDATE
  TO authenticated
  USING ((SELECT public.is_admin()))
  WITH CHECK ((SELECT public.is_admin()));

DROP POLICY IF EXISTS "promotions_delete_authenticated" ON public.promotions;
CREATE POLICY "promotions_delete_authenticated"
  ON public.promotions
  FOR DELETE
  TO authenticated
  USING ((SELECT public.is_admin()));

-- -----------------------------------------------------------------------------
-- 6.11 Políticas de `public.orders`
-- Los clientes consultan únicamente sus propios pedidos y crean/cancelan órdenes
-- exclusivamente mediante las RPCs atómicas `create_order_atomic` y
-- `cancel_order_and_restore_stock`, impidiendo adulteración de totales o estados.
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS "orders_select_authenticated" ON public.orders;
CREATE POLICY "orders_select_authenticated"
  ON public.orders
  FOR SELECT
  TO authenticated
  USING (
    user_id = (SELECT auth.uid())
    OR (SELECT public.is_admin())
  );

DROP POLICY IF EXISTS "orders_insert_authenticated" ON public.orders;
CREATE POLICY "orders_insert_authenticated"
  ON public.orders
  FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT public.is_admin()));

DROP POLICY IF EXISTS "orders_update_authenticated" ON public.orders;
CREATE POLICY "orders_update_authenticated"
  ON public.orders
  FOR UPDATE
  TO authenticated
  USING ((SELECT public.is_admin()))
  WITH CHECK ((SELECT public.is_admin()));

DROP POLICY IF EXISTS "orders_delete_authenticated" ON public.orders;
CREATE POLICY "orders_delete_authenticated"
  ON public.orders
  FOR DELETE
  TO authenticated
  USING ((SELECT public.is_admin()));

-- -----------------------------------------------------------------------------
-- 6.12 Políticas de `public.order_items`
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS "order_items_select_authenticated" ON public.order_items;
CREATE POLICY "order_items_select_authenticated"
  ON public.order_items
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.orders AS o
      WHERE o.id = order_items.order_id
        AND o.user_id = (SELECT auth.uid())
    )
    OR (SELECT public.is_admin())
  );

DROP POLICY IF EXISTS "order_items_insert_authenticated" ON public.order_items;
CREATE POLICY "order_items_insert_authenticated"
  ON public.order_items
  FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT public.is_admin()));

DROP POLICY IF EXISTS "order_items_update_authenticated" ON public.order_items;
CREATE POLICY "order_items_update_authenticated"
  ON public.order_items
  FOR UPDATE
  TO authenticated
  USING ((SELECT public.is_admin()))
  WITH CHECK ((SELECT public.is_admin()));

DROP POLICY IF EXISTS "order_items_delete_authenticated" ON public.order_items;
CREATE POLICY "order_items_delete_authenticated"
  ON public.order_items
  FOR DELETE
  TO authenticated
  USING ((SELECT public.is_admin()));

-- -----------------------------------------------------------------------------
-- 6.13 Políticas de `public.inventory_logs`
-- Bitácora estrictamente de solo lectura para administradores; la escritura ocurre
-- exclusivamente mediante funciones `SECURITY DEFINER` o migraciones/servidor.
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS "inventory_logs_select_authenticated" ON public.inventory_logs;
CREATE POLICY "inventory_logs_select_authenticated"
  ON public.inventory_logs
  FOR SELECT
  TO authenticated
  USING ((SELECT public.is_admin()));

-- -----------------------------------------------------------------------------
-- 6.14 Políticas de `public.store_settings`
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS "store_settings_select_anon" ON public.store_settings;
CREATE POLICY "store_settings_select_anon"
  ON public.store_settings
  FOR SELECT
  TO anon
  USING (is_public = true);

DROP POLICY IF EXISTS "store_settings_select_authenticated" ON public.store_settings;
CREATE POLICY "store_settings_select_authenticated"
  ON public.store_settings
  FOR SELECT
  TO authenticated
  USING (
    is_public = true
    OR (SELECT public.is_admin())
  );

DROP POLICY IF EXISTS "store_settings_insert_authenticated" ON public.store_settings;
CREATE POLICY "store_settings_insert_authenticated"
  ON public.store_settings
  FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT public.is_admin()));

DROP POLICY IF EXISTS "store_settings_update_authenticated" ON public.store_settings;
CREATE POLICY "store_settings_update_authenticated"
  ON public.store_settings
  FOR UPDATE
  TO authenticated
  USING ((SELECT public.is_admin()))
  WITH CHECK ((SELECT public.is_admin()));

DROP POLICY IF EXISTS "store_settings_delete_authenticated" ON public.store_settings;
CREATE POLICY "store_settings_delete_authenticated"
  ON public.store_settings
  FOR DELETE
  TO authenticated
  USING ((SELECT public.is_admin()));

-- -----------------------------------------------------------------------------
-- 6.15 Políticas de `public.audit_logs`
-- Bitácora inmutable reservada exclusivamente para lectura de administradores.
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS "audit_logs_select_authenticated" ON public.audit_logs;
CREATE POLICY "audit_logs_select_authenticated"
  ON public.audit_logs
  FOR SELECT
  TO authenticated
  USING ((SELECT public.is_admin()));

-- =============================================================================
-- SECCIÓN 7: PRIVILEGIOS EXPLÍCITOS DE MÍNIMO PRIVILEGIO (`REVOKE` / `GRANT`)
-- =============================================================================

-- Acceso de uso al esquema `public`
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;

-- Limpieza preventiva de privilegios por defecto en tablas y secuencias para roles cliente
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM PUBLIC, anon, authenticated;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM PUBLIC, anon, authenticated;

-- El rol de backend `service_role` conserva acceso administrativo completo en servidor
GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO service_role;

-- Privilegios exactos de lectura pública (`anon`) únicamente en tablas de vitrina
GRANT SELECT ON TABLE
  public.brands,
  public.categories,
  public.products,
  public.product_variants,
  public.product_images,
  public.promotions,
  public.store_settings
TO anon;

-- Privilegios exactos para usuarios autenticados (`authenticated`), gobernados fila a fila por RLS
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
  public.profiles,
  public.addresses,
  public.brands,
  public.categories,
  public.products,
  public.product_variants,
  public.product_images,
  public.cart_items,
  public.promotions,
  public.orders,
  public.order_items,
  public.store_settings
TO authenticated;

GRANT SELECT, INSERT, DELETE ON TABLE public.favorites TO authenticated;

-- Sin escritura directa (`INSERT`, `UPDATE`, `DELETE`) en `inventory_logs` ni `audit_logs`
-- para roles de cliente; solo lectura para `authenticated` (filtrada a `is_admin()` por RLS).
GRANT SELECT ON TABLE
  public.inventory_logs,
  public.audit_logs
TO authenticated;

-- Cierre estricto de privilegios de ejecución en las 8 funciones del esquema `public`
-- (revoca tanto `PUBLIC` de PostgreSQL como los `DEFAULT PRIVILEGES` automáticos de Supabase
-- hacia `anon` y `authenticated` sobre funciones de trigger y `SECURITY DEFINER`).
REVOKE ALL ON FUNCTION public.set_updated_at() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.normalize_promotion_fields() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.prevent_profile_privilege_escalation() FROM PUBLIC, anon, authenticated;

-- `is_admin()` requiere `EXECUTE` en `anon` y `authenticated` para evaluarse de forma segura en políticas RLS
REVOKE ALL ON FUNCTION public.is_admin() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.is_admin() TO anon, authenticated, service_role;

-- RPCs transaccionales exclusivas para usuarios autenticados y backend (`service_role`)
REVOKE ALL ON FUNCTION public.create_order_atomic(JSONB, TEXT, JSONB, TEXT, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_order_atomic(JSONB, TEXT, JSONB, TEXT, TEXT, TEXT) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.cancel_order_and_restore_stock(UUID, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.cancel_order_and_restore_stock(UUID, TEXT) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.adjust_variant_stock(UUID, INTEGER, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.adjust_variant_stock(UUID, INTEGER, TEXT, TEXT) TO authenticated, service_role;

COMMIT;
