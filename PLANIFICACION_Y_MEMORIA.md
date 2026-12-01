# BRENKI SHOP — Planificación Maestra, Lineamientos y Memoria de Proyecto

> **Propósito de este documento**: Fuente única de verdad (SSOT) para el diseño, arquitectura, seguridad, automatización y seguimiento de avances de la tienda online de **Brenki** (Manta, Ecuador). Está estructurado modularmente para que los agentes de desarrollo lean solo las secciones necesarias en cada sesión, preservando contexto y minimizando el consumo de tokens.

---

## 0. Estado Actual y Protocolo de Memoria (Lectura Obligatoria al Iniciar Sesión)

| Campo | Valor |
| :--- | :--- |
| **Proyecto** | Brenki Shop — E-commerce minimalista adaptativo (Manta, Ecuador) |
| **Fase Actual** | **PROYECTO COMPLETADO Y VERIFICADO EN PRODUCCIÓN (Fases 0 a 6 al 100%)** |
| **Última Actualización** | 2026-11-30 |
| **Stack Instalado** | Next.js `16.4.6` (Turbopack, `cacheComponents: true`, PPR, `src/proxy.ts`) · React `19.3.0` · Tailwind CSS `4.3.3` · TypeScript strict · Vitest `5` (96 tests) · Supabase SSR (`@supabase/ssr`) · Zod · Lucide · Sharp |
| **Repositorio GitHub** | `https://github.com/benjiegonzalez94/brenki-shop` (rama `main` conectada y sincronizada) |
| **Proyecto Vercel** | `brenki-shop` (`prj_AeH5nz9azN55FR5mSze0DANcTCkR`, team `ben-tic` / `team_9WXcxsflsw71DCUekaUMUBVU`) · Producción: `https://brenki-shop.vercel.app` (`READY`) |
| **Proyecto Supabase (MCP Activo)** | `BrenkiShop` (`ztdjsxvbckrdwhbsvzuh`, org `Brenki Shop` / `rigaugtpkuoklnulgqll`, `us-east-1`, PostgreSQL `17.12`) · URL y Publishable Key sincronizadas en Vercel y `.env.local` |
| **Próximo Hito** | Operación comercial: registrar primer usuario administrador, cargar fotos reales adicionales desde `/admin/productos`, configurar cuenta bancaria real en `/admin/configuracion` y opcionalmente agregar credenciales PayPhone/Resend y dominio propio (`brenki.ec`) |

### Protocolo de Ahorro de Tokens para Agentes
1. **Inicio de sesión**: Leer únicamente la **Sección 0**, la **Sección 10 (Checklist de la fase activa)** y la **Sección 12 (Bitácora reciente)** antes de actuar.
2. **No re-inspeccionar imágenes de identidad**: Todos los códigos HEX, dimensiones de logos, tipografía, datos de contacto y atributos del catálogo inicial ya están documentados con exactitud en la **Sección 1**.
3. **Cierre de cada hito**: Actualizar obligatoriamente el estado de los checkboxes en la **Sección 10** y añadir una fila concisa en la **Sección 12** con archivos creados, migraciones aplicadas y siguiente paso.
4. **Cero secretos en este documento**: Nunca escribir API keys, contraseñas, tokens o credenciales reales aquí ni en Git. Solo documentar nombres de variables de entorno.

---

## 1. Identidad de Marca, Recursos y Sistema de Diseño

### 1.1 ADN de Marca
- **Nombre**: **BRENKI** (`@brenki.ec`)
- **Origen**: Manta, Manabí, Ecuador (`MADE IN ECUADOR`)
- **Contacto Oficial Detectado**: Teléfono / WhatsApp `0979612674` (`+593 97 961 2674`) · Instagram `@brenki.ec`
- **Enfoque de Producto**:
  - **Lanzamiento (MVP)**: Camisetas oversize minimalistas (ej. línea *Brenki Basics* — cuello reforzado, corte oversize, 80% algodón / 20% poliéster, tallas `S`, `M`, `L`, `XL`).
  - **Escalabilidad futura**: Ropa y accesorios en general, **incluyendo productos de marcas externas** (el modelo de datos separa `brands` y `categories` desde el día 1).
- **Dirección Estética (extraída del Moodboard `Collage Identidad.png` y Etiquetas)**:
  - **Minimalismo editorial urbano (estilo Essentials / streetwear limpio)** con orgullo ecuatoriano y vibra costeña de Manta.
  - Protagonismo absoluto de la prenda sobre fondos limpios (`#FFFFFF`, `#F2F2F2`, `#D9CDBF`).
  - Detalles gráficos inspirados en las **etiquetas oficiales de Brenki**: grillas técnicas con bordes finos de 1–2px, tipografía estructurada, sellos `MADE IN ECUADOR`, íconos vectoriales de cuidado textil (`30°`, no blanqueador, secadora baja, no planchar) y tarjetas de talla limpias.

### 1.2 Inventario de Recursos de Identidad (Masters en el Workspace)

> **Regla de gestión de assets**: Conservar las carpetas originales intactas como masters de alta resolución (o moverlas a `docs/brand-assets/` si se aprueba), y generar versiones ligeras WebP/PNG + SVG/Favicons optimizados dentro de `public/brand/` para producción.

| Carpeta / Archivo | Resolución | Peso | Uso Recomendado en la Web |
| :--- | :---: | :---: | :--- |
| `Negro/LetraBrenki.png` | 4003×1062 | 36.1 KB | Wordmark principal en Navbar modo claro (`#F2F2F2` / `#FFFFFF`) |
| `Negro/LogoBrenki.png` | 2349×3643 | 95.4 KB | Isotipo llama "B" para secciones editoriales claras y watermarks |
| `Negro/FullBrenki.png` | 1705×3112 | 108 KB | Pantalla de carga, correos transaccionales, portada About / Nosotros |
| `Negro/RoundBrenki.png` | 3408×3408 | 165.5 KB | Favicon, ícono PWA, avatar de marca, sello de autenticidad |
| `Blanco/LetraBrenki.png` | 4003×1062 | 127.6 KB | Wordmark en Footer oscuro (`#0D0D0D`), Hero con foto oscura, Admin sidebar dark |
| `Blanco/LogoBrenki.png` | 2349×3643 | 241.3 KB | Isotipo sobre fondos oscuros (`#0D0D0D`, `#252126`) |
| `Blanco/FullBrenki.png` | 1705×3112 | 222.9 KB | Banners oscuros, pantallas de login/registro split-screen |
| `Blanco/RoundBrenki.png` | 3408×3408 | 382.7 KB | Sello en footer oscuro, favicon para navegadores en modo oscuro |
| `Etiquetas Brenki Nuevas/1–5.png` | 4050×2700 | ~181 KB | Referencia visual de ficha técnica (versión negra, tallas S, M, L, XL) |
| `Etiquetas Brenki Nuevas/6–9.png` | 4050×2700 | ~195 KB | Referencia visual de ficha técnica (versión blanca sobre oscuro) |
| `Publicidad/Brenki Basics.jpg` | 1293×1084 | 757 KB | Foto inicial de campaña / referencia del primer producto *Oversize Básica* |
| `Identidad/Collage Identidad.png` | 1333×2000 | 4.5 MB | Moodboard de referencia estética (no publicar directo por peso/derechos) |
| `Identidad/Colores*.png` & `Colorimetría.png` | — | ~10 KB | Paletas oficiales Adobe Color documentadas en la tabla siguiente |

### 1.3 Paleta de Colores Oficial y Tokens Semánticos (WCAG 2.1 AA Verificado)

Todos los colores provienen de los 4 archivos de `Identidad/`:

| Token CSS | HEX Oficial | Origen | Rol en la Interfaz | Nota de Accesibilidad (Contraste) |
| :--- | :---: | :--- | :--- | :--- |
| `--bg-primary` | `#F2F2F2` | Tipografía | Fondo principal minimalista (off-white) | Base clara de baja fatiga visual |
| `--bg-surface` | `#FFFFFF` | Base UI | Tarjetas de producto, modales, inputs | Separación sutil respecto a `#F2F2F2` |
| `--bg-editorial` | `#D9CDBF` | Apagados | Bloques editoriales, banners suaves, pills | Arena cálida — texto `#0D0D0D` (>11:1) |
| `--bg-dark` | `#0D0D0D` | Tipografía | Footer, CTA principal, header oscuro, badges | Contraste con `#F2F2F2`: **17.4:1 (AAA)** |
| `--bg-dark-elevated` | `#252126` | Obscuros | Tarjetas/paneles en secciones oscuras y sidebar Admin | Contraste con `#F2F2F2`: **14.3:1 (AAA)** |
| `--text-primary` | `#0D0D0D` | Tipografía | Títulos, párrafos principales, precios | Máxima legibilidad sobre claro |
| `--text-secondary` | `#595959` | Ajuste AA de `#8C8C8C` | Subtítulos, descripciones, metadatos | **Ajuste obligatorio**: `#8C8C8C` sobre `#F2F2F2` da ~3.0:1 (no pasa AA en texto normal); `#595959` garantiza **≥6.2:1 (AA/AAA)** |
| `--border-subtle` | `#D9CDBF` / `#E0E0E0` | Apagados / Neutro | Separadores y bordes minimalistas | `#8C8C8C` / `#8C8380` solo para bordes de inputs activos o íconos decorativos |
| `--brand-ocean` | `#0367A6` | Tipografía / Apagados | Color de marca primario: links, focus rings, estados activos | Contraste sobre `#FFFFFF` / `#F2F2F2`: **≥5.5:1 (AA)** |
| `--brand-pacific` | `#659DBF` | Colorimetría | Acento secundario, estados hover suaves, badges informativos | Usar con texto `#0D0D0D` encima (no blanco en texto pequeño) |
| `--brand-flame` | `#F25835` | Tipografía | Acento energético: badges `OFERTA`, alertas de stock bajo, descuento | Sobre fondo `#F25835` usar texto `#0D0D0D` en badges pequeños, o usar `#C83E1F` para texto de error sobre blanco (**≥4.8:1 AA**) |
| `--earth-sand` | `#D3C296` | Colorimetría | Fondos promocionales suaves / detalles editoriales | Texto `#0D0D0D` encima |
| `--earth-ochre` | `#D9AF62` | Apagados | Acento cálido para estrellas/destacados | Decorativo o texto `#0D0D0D` |
| `--earth-terracotta` | `#8C5642` | Apagados / Obscuros | Acento terroso editorial / categorías | Contraste con `#FFFFFF`: **≥5.4:1 (AA)** |
| `--earth-cacao` | `#582B16` | Colorimetría | Acento profundo tierra | Contraste con `#F2F2F2`: **≥11.2:1 (AAA)** |
| `--earth-olive` | `#9B9269` / `#594507` | Colorimetría / Obscuros | Etiquetas de colección / estado orgánico | `#594507` con texto blanco pasa AA |
| `--earth-mist` | `#A6B3B9` | Colorimetría | Fondos deshabilitados / estados neutros | — |

### 1.4 Tipografía
- **Display / Encabezados (`--font-display`)**: **`Space Grotesk`** (weights 500, 600, 700) — Geométrica, carácter urbano contemporáneo que armoniza con el wordmark heavy `BRENKI`.
- **Cuerpo e Interfaz (`--font-sans`)**: **`Plus Jakarta Sans`** (weights 400, 500, 600, 700) — Altamente legible en pantallas pequeñas y grandes, limpia y con excelente soporte en español.
- **Datos técnicos, tallas, SKUs y precios (`--font-mono`)**: **`JetBrains Mono`** (weights 400, 500) con `font-variant-numeric: tabular-nums` — Refuerza la estética de las etiquetas Brenki (`80% COTTON · 20% POLYESTER · MADE IN ECUADOR`).

### 1.5 Primer Producto Real (Seed Inicial del Catálogo)
- **Producto**: `Camiseta Oversize Básica Brenki`
- **Marca**: `Brenki` · **Categoría**: `Camisetas Oversize`
- **Especificaciones**: Cuello reforzado, corte oversize, `80% Algodón / 20% Poliéster`, Hecho en Ecuador.
- **Tallas**: `S`, `M`, `L`, `XL`
- **Colores (10)**: Negro (`#0D0D0D`), Plomo (`#6E6E6E`), Gris (`#E5E5E5`), Blanco (`#FFFFFF`), Beige (`#F5E6A8`), Mocca (`#C4A48F`), Café (`#9E725B`), Rosa (`#F7C5C8`), Marino (`#1D3C85`), Olivo (`#6E961E`).

---

## 2. Arquitectura Tecnológica y Automatización (Stack & CI/CD)

### 2.1 Stack Seleccionado
| Capa | Tecnología | Justificación |
| :--- | :--- | :--- |
| **Framework Fullstack** | **Next.js 15+ (App Router)** + **React 19** + **TypeScript (`strict`)** | SEO nativo (SSR/ISR) para posicionar en Ecuador, Server Actions seguros, optimización de imágenes (`next/image`), una sola base de código fácil de mantener. |
| **UI & Estilos** | **Tailwind CSS v4** + **shadcn/ui (Radix UI)** + **Lucide Icons** | Accesibilidad WCAG 2.1 AA integrada (teclado, foco, ARIA), minimalismo 100% personalizable, peso mínimo. |
| **Base de Datos, Auth & Storage** | **Supabase** (PostgreSQL + Auth + Storage + Edge Functions) | Integración directa con **Supabase MCP** para migraciones, consultas, RLS, auditoría de seguridad y generación automática de tipos TypeScript. |
| **Validación & Formularios** | **Zod** + **React Hook Form** | Validación de esquemas idéntica en cliente y servidor; prevención de datos maliciosos. |
| **Testing Automatizado** | **Vitest** (unit/integration) + **Playwright** (E2E móvil y desktop) | Detección automática de regresiones antes de publicar en producción. |
| **Correos Transaccionales** | **Resend** (plan gratuito: 3,000 emails/mes) | Confirmaciones de pedido y actualizaciones de estado con plantillas limpias de Brenki. |
| **Hosting & Despliegue Continuo** | **Vercel** conectado a **GitHub** (`main`) | Cada merge/push a `main` se despliega automáticamente en producción (~60s) con SSL gratis, CDN global y *Preview URLs* por cada Pull Request. |

### 2.2 Pipeline de Automatización (CI/CD & MCP)
```mermaid
flowchart LR
    A["Desarrollo con Equipo de Agentes (rama feat/*)"] --> B["Pull Request a main en GitHub"]
    B --> C["GitHub Actions: Lint + Typecheck + Vitest + Build"]
    B --> D["Vercel Preview Deployment (prueba en móvil)"]
    C --> E{"¿Checks verdes y revisión QA?"}
    E -- Sí --> F["Merge a main"]
    F --> G["Despliegue Automático Inmediato a Producción (Vercel)"]
    H["Cambios de BD / RLS"] --> I["Agente vía Supabase MCP (apply_migration + get_advisors + generate_typescript_types)"]
    I --> A
```

- **Regla de despliegue**: `main` es siempre estable y desplegable. Ningún cambio pasa a `main` sin pasar `npm run lint`, `npm run typecheck`, tests críticos y verificación del Agente QA.
- **Sincronización BD ↔ Código**: Toda modificación de esquema se aplica vía **Supabase MCP** (`apply_migration`), se guarda su archivo SQL en `supabase/migrations/` para trazabilidad en Git, se audita con `get_advisors` y se regeneran los tipos en `src/types/database.types.ts`.

---

## 3. Alcance Funcional (Cliente y Administrador)

### 3.1 Experiencia del Cliente (Storefront — Mobile-First)
1. **Home Minimalista**:
   - Barra superior de anuncios administrable (ej. *"Envíos desde Manta a todo el Ecuador · Envío gratis desde \$60"*).
   - Hero adaptativo limpio con CTA directo al catálogo.
   - Colección destacada / *Nuevos Drops*.
   - Navegación por categorías (escalable a camisetas, hoodies, gorras, accesorios) y marcas.
   - Sección de identidad *"Hecho en Ecuador — Calidad Brenki"* (estilo ficha técnica).
2. **Catálogo y Búsqueda (`/tienda`)**:
   - Búsqueda rápida por nombre, descripción o marca.
   - Filtros combinables: categoría, marca, talla, color (swatches visuales), rango de precio, solo en stock y promociones activas.
   - Ordenamiento: Destacados, Más recientes, Precio menor a mayor / mayor a menor.
   - Tarjetas de producto con cambio rápido de imagen al hacer hover/tap, badges (`NUEVO`, `-20%`, `AGOTADO`) y acceso directo a favoritos.
3. **Página de Detalle de Producto (`/producto/[slug]`)**:
   - Galería responsive con gestos táctiles (swipe) en móvil y zoom en escritorio.
   - Selector de color y talla vinculado al inventario real por variante (tallas agotadas claramente indicadas y deshabilitadas de forma accesible).
   - Indicador sutil de últimas unidades (ej. *"¡Quedan solo 2 en talla L!"*).
   - **Ficha Técnica estilo Etiqueta Brenki**: composición, tabla de medidas oversize (cm) y símbolos SVG de cuidado de lavado.
   - Botones de "Agregar al carrito" y "Guardar en favoritos".
4. **Carrito Persistente y Favoritos**:
   - Drawer deslizable en desktop/móvil + vista completa `/carrito`.
   - Invitados: guardado en `localStorage`; al iniciar sesión o registrarse, **se fusiona automáticamente** con el carrito de su cuenta en Supabase.
   - Aplicación de cupones de descuento con validación instantánea en servidor.
5. **Perfil de Cliente (`/cuenta`)**:
   - **Mis Datos**: nombre completo, teléfono/WhatsApp, cédula o RUC (opcional para comprobante/facturación en Ecuador), correo.
   - **Mis Direcciones**: CRUD de direcciones de entrega adaptadas a Ecuador (`Provincia`, `Ciudad`, `Dirección principal`, `Referencia` [obligatoria para entregas exitosas en Ecuador], `Teléfono de quien recibe`, `Dirección predeterminada`).
   - **Mis Favoritos**: lista sincronizada con botón "Agregar al carrito".
   - **Mis Pedidos**: historial completo con barra de progreso visual, desglose de precios, número de guía de rastreo y botón de soporte directo a WhatsApp con el número de pedido prellenado.
6. **Checkout Seguro (`/checkout`)**:
   - Flujo en pasos claros: (1) Contacto y Dirección (autocompletada del perfil), (2) Método de Envío (Retiro/Delivery Manta, Manabí, Envío Nacional Ecuador), (3) Método de Pago y Resumen final transparente (Subtotal, Descuento, Envío, IVA configurable, Total en USD `$`).

### 3.2 Panel de Administración (`/admin`) — Accesible desde Móvil y Escritorio
1. **Dashboard Ejecutivo**:
   - KPIs: ventas del día/semana/mes, pedidos pendientes de validación/envío, ticket promedio.
   - Alertas inmediatas de variantes con stock bajo o agotado.
2. **Gestión de Productos y Variantes**:
   - Crear, editar, duplicar o archivar productos (marca Brenki o marca externa, categoría, precio base, precio anterior tachado, composición, guía de tallas).
   - Matriz visual de variantes (`Color × Talla`) con SKU automático, código HEX, stock y precio opcional por variante.
   - Subida múltiple de fotos (compatible con cámara/galería del teléfono) con compresión automática a WebP antes de subir a Supabase Storage.
3. **Gestión Rápida de Stock**:
   - Vista optimizada tipo inventario rápido con botones táctiles `-` / `+` y edición directa de cantidad.
   - Registro automático en `inventory_logs` de cada ingreso, venta o ajuste manual.
4. **Promociones y Descuentos**:
   - **Cupones**: código personalizado, tipo (`%`, monto fijo `$`, o `envío gratis`), mínimo de compra, fecha de vigencia, límite de usos globales y por cliente, alcance (toda la tienda, una categoría o un producto).
   - **Campañas / Ofertas**: activación de descuentos directos y edición del banner promocional de la tienda.
5. **Gestión de Pedidos**:
   - Filtro por estado (`Pendiente pago`, `Pagado`, `Preparando`, `Enviado`, `Entregado`, `Cancelado`).
   - Visor seguro (Signed URL) de comprobantes de transferencia bancaria con botón de **Aprobar / Rechazar pago**.
   - Registro de courier (Servientrega, Tramaco, Urbano, Delivery Manta) y número de guía.
   - Botón 1-clic para abrir WhatsApp del cliente con mensaje automático de actualización del pedido.
6. **Categorías, Marcas y Configuración de Tienda**:
   - CRUD de categorías y marcas (preparado para vender ropa/accesorios de terceros en el futuro).
   - Parámetros editables sin tocar código: tarifas de envío por zona, monto mínimo para envío gratis, cuentas bancarias para transferencias, porcentaje de IVA, WhatsApp/redes de contacto.

---

## 4. Estrategia de Pagos y Logística (Ecuador)

### 4.1 Moneda e Impuestos
- Moneda: **USD (`$`)** almacenada internamente en **centavos (`INTEGER`)** para precisión matemática absoluta (ej. `$25.00` = `2500`).
- **IVA**: Configurable desde `store_settings` (ej. `0%` para régimen RIMPE Negocio Popular si aplica, o `15%` IVA Ecuador general, con opción de indicar si los precios mostrados ya incluyen impuestos).

### 4.2 Métodos de Pago (Arquitectura Modular `PaymentProvider`)
1. **Pasarela de Tarjetas Ecuador (Recomendado: PayPhone; alternativas: Kushki / Datafast / Nuvei)**:
   - Integración mediante botón/API oficial tokenizada (PCI-DSS Nivel 1).
   - **Zero Card Data**: Nuestra web nunca recibe, procesa ni almacena números de tarjeta, fechas ni CVV.
   - Confirmación definitiva del pedido **exclusivamente** vía webhook/verificación servidor-a-servidor con firma criptográfica.
2. **Transferencia / Depósito Bancario Ecuador** (Banco Pichincha, Produbanco, Guayaquil, Pacífico):
   - Al elegir transferencia, el cliente ve los datos bancarios oficiales de Brenki, sube la foto/PDF del comprobante (almacenado en bucket privado `payment-proofs`) y el pedido queda en estado `awaiting_verification` hasta la aprobación del admin.
3. **Pago Contra Entrega (Opcional, solo Manta)**:
   - Activable/desactivable desde `/admin/configuracion` exclusivamente para zona `Manta`.

---

## 5. Modelo de Datos Relacional (Supabase / PostgreSQL)

### 5.1 Diagrama Entidad-Relación (Resumen)
```mermaid
erDiagram
    profiles ||--o{ addresses : has
    profiles ||--o{ favorites : saves
    profiles ||--o{ cart_items : owns
    profiles ||--o{ orders : places
    brands ||--o{ products : manufactures
    categories ||--o{ products : groups
    products ||--o{ product_variants : has
    products ||--o{ product_images : displays
    product_variants ||--o{ cart_items : referenced_by
    product_variants ||--o{ order_items : ordered_in
    product_variants ||--o{ inventory_logs : tracks
    promotions ||--o{ orders : applied_to
    orders ||--|{ order_items : contains
```

### 5.2 Tablas Principales
| Tabla | Propósito | Campos Clave y Reglas |
| :--- | :--- | :--- |
| `profiles` | Perfil extendido de `auth.users` | `id (UUID PK FK)`, `full_name`, `phone`, `id_number`, `role ('customer'\|'admin', default 'customer')`, `created_at`, `updated_at`. Trigger automático en signup. |
| `addresses` | Direcciones de entrega del cliente | `id`, `user_id`, `label`, `recipient_name`, `phone`, `province`, `city`, `street_address`, `reference`, `postal_code`, `is_default`. |
| `brands` | Marcas del catálogo | `id`, `name`, `slug (UNIQUE)`, `logo_url`, `is_active`. Seed inicial: `Brenki`. |
| `categories` | Categorías jerárquicas | `id`, `name`, `slug (UNIQUE)`, `parent_id`, `description`, `sort_order`, `is_active`. Seed inicial: `Camisetas Oversize`. |
| `products` | Productos base | `id`, `brand_id`, `category_id`, `name`, `slug (UNIQUE)`, `description`, `composition`, `care_instructions (JSONB)`, `size_guide (JSONB)`, `base_price_cents`, `compare_at_price_cents`, `is_featured`, `is_active`. |
| `product_variants` | Variantes con stock real | `id`, `product_id`, `sku (UNIQUE)`, `color_name`, `color_hex`, `size`, `stock_quantity (CHECK >= 0)`, `low_stock_threshold`, `price_override_cents`, `is_active`. |
| `product_images` | Galería por producto/color | `id`, `product_id`, `color_name (nullable)`, `storage_path`, `alt_text`, `sort_order`, `is_primary`. |
| `favorites` | Lista de deseos del cliente | `user_id`, `product_id`, `created_at` (PK compuesta). |
| `cart_items` | Carrito persistente | `id`, `user_id`, `variant_id`, `quantity (CHECK > 0)`, `updated_at` (UNIQUE `user_id, variant_id`). |
| `promotions` | Cupones y descuentos | `id`, `name`, `code (UNIQUE nullable)`, `discount_type`, `discount_value`, `min_order_cents`, `max_uses`, `current_uses`, `per_user_limit`, `starts_at`, `ends_at`, `applies_to_category_id`, `applies_to_product_id`, `is_active`. |
| `orders` | Órdenes de compra | `id`, `order_number (UNIQUE)`, `user_id`, `status`, `payment_method`, `payment_status`, `payment_reference`, `payment_proof_path`, `subtotal_cents`, `discount_cents`, `shipping_cents`, `tax_cents`, `total_cents`, `promotion_id`, `shipping_address_snapshot (JSONB)`, `shipping_carrier`, `tracking_number`, `customer_notes`, `admin_notes`. |
| `order_items` | Líneas inmutables de cada pedido | `id`, `order_id`, `product_id`, `variant_id`, `product_name_snapshot`, `variant_snapshot (JSONB)`, `unit_price_cents`, `quantity`, `line_total_cents`. |
| `inventory_logs` | Auditoría de movimientos de stock | `id`, `variant_id`, `delta`, `reason`, `reference_id`, `actor_id`, `created_at`. |
| `store_settings` | Parámetros globales de tienda | `key (PK)`, `value (JSONB)`, `updated_at`. |
| `audit_logs` | Trazabilidad de acciones admin | `id`, `actor_id`, `action`, `entity_type`, `entity_id`, `metadata (JSONB)`, `created_at`. |

### 5.3 Integridad Transaccional de Stock
- Se creará la función RPC en PostgreSQL **`create_order_atomic(...)`** ejecutada dentro de una transacción con bloqueo de fila (`SELECT ... FOR UPDATE` sobre `product_variants`).
- Garantiza que: (1) el precio y descuento se calculan 100% en base de datos/servidor, (2) no exista sobreventa por compras simultáneas, (3) se descuente stock y se inserte el registro en `inventory_logs` atómicamente, y (4) si el pedido se cancela, una RPC `cancel_order_and_restore_stock(...)` reponga el stock de manera trazable.

---

## 6. Seguridad de la Información (Security-by-Design)

### 6.1 Matriz de Controles Obligatorios
1. **Row Level Security (RLS) en el 100% de las tablas**:
   - Ninguna tabla se crea sin `ALTER TABLE ... ENABLE ROW LEVEL SECURITY;`.
   - Función auxiliar `public.is_admin()` (`SECURITY DEFINER`, `SET search_path = public`) que verifica si `auth.uid()` tiene `role = 'admin'` en `profiles`.
   - **Prevención de escalada de privilegios**: La política `UPDATE` en `profiles` para clientes prohíbe explícitamente modificar la columna `role` (mediante `WITH CHECK` + trigger `prevent_role_self_escalation`).
   - Los clientes solo ven y editan sus propios `profiles`, `addresses`, `favorites`, `cart_items` y `orders`.
   - El catálogo (`brands`, `categories`, `products`, `product_variants`, `product_images`) es de solo lectura pública únicamente cuando `is_active = true`; escritura reservada a `is_admin()`.
2. **Autenticación y Sesiones**:
   - `@supabase/ssr` con cookies `HttpOnly`, `Secure`, `SameSite=Lax`.
   - Defensa en profundidad para `/admin`: verificación en (1) `middleware.ts`, (2) Server Components / Server Actions (`requireAdmin()`), y (3) RLS en PostgreSQL.
   - **Secretos**: `NEXT_PUBLIC_SUPABASE_URL` y `NEXT_PUBLIC_SUPABASE_ANON_KEY` son las únicas llaves públicas. `SUPABASE_SERVICE_ROLE_KEY`, tokens de pasarela de pago y llaves de Resend son estrictamente server-only (`.env.local` excluido en `.gitignore` y variables encriptadas en Vercel).
3. **Protección de Datos Bancarios y Financieros**:
   - Cero almacenamiento de tarjetas (PCI-DSS delegado a la pasarela).
   - Validación server-side de todos los precios, cupones, stock y costos de envío antes de generar el cobro.
   - Validación criptográfica de webhooks de pago + idempotencia (un webhook duplicado nunca duplica pedido ni descuenta stock dos veces).
   - Bucket `payment-proofs` **privado**: solo permite `JPEG/PNG/WEBP/PDF` ≤ 5 MB y se visualiza únicamente con URLs firmadas de 60 segundos.
4. **Hardening HTTP y Protección OWASP Top 10**:
   - Cabeceras en `next.config.ts`: `Content-Security-Policy`, `Strict-Transport-Security`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`.
   - Validación estricta con **Zod** en cada Server Action y Route Handler.
   - Rate limiting en login, registro, aplicación de cupones y checkout.
   - **LOPDP (Ley Orgánica de Protección de Datos Personales de Ecuador)**: política de privacidad clara, consentimiento explícito en registro, minimización de datos, cero datos personales (PII) en logs de consola o errores del cliente.
5. **Auditoría Continua**:
   - Tras cada migración de Supabase se ejecuta `get_advisors` (`security` y `performance`) vía MCP y se resuelven todos los hallazgos críticos antes de continuar.

---

## 7. Lineamientos de Accesibilidad (WCAG 2.1 Nivel AA)

- **Navegación por teclado**: Todos los menús, selectores de talla/color, drawer del carrito, modales y tablas del panel admin deben operarse con `Tab`, `Shift+Tab`, `Enter`, `Space` y `Esc`, más un enlace `Saltar al contenido principal`.
- **Foco visible**: Anillo de foco nítido (`ring-2 ring-[#0367A6] ring-offset-2`) nunca eliminado con `outline: none` sin reemplazo.
- **Contraste verificado**: Mínimo `4.5:1` en texto normal y `3:1` en texto grande/controles UI (aplicando el ajuste `#595959` para texto secundario sobre `#F2F2F2`).
- **Usabilidad táctil (Móvil)**: Áreas clicables mínimas de `44×44px` (especialmente botones de talla, swatches de color, cantidades y botones `-`/`+` del administrador).
- **Semántica y lectores de pantalla**: HTML semántico (`<header>`, `<nav>`, `<main>`, `<section>`, `<footer>`), un único `<h1>` por página, `aria-live="polite"` para notificaciones del carrito y validaciones, `alt` obligatorio en imágenes de producto y `<label>` explícitos en todo formulario.
- **Movimiento reducido**: Respetar `@media (prefers-reduced-motion: reduce)` en todas las transiciones.
- **Panel Admin amigable**: Lenguaje claro en español (sin jerga técnica), diálogos de confirmación claros antes de borrar o cancelar pedidos, y diseño adaptable para administrar stock y pedidos cómodamente desde el celular.

---

## 8. Estándares de Código, Estructura y Mantenibilidad

### 8.1 Estructura de Carpetas Propuesta
```text
brenki-shop/
├── .github/workflows/ci.yml        # Lint, typecheck, tests y build automático
├── docs/brand-assets/              # Masters originales (o carpetas actuales preservadas)
├── public/brand/                   # Logos optimizados (WebP/PNG/SVG) y favicons
├── supabase/migrations/            # Historial SQL versionado sincronizado con MCP
├── src/
│   ├── app/
│   │   ├── (store)/                # Rutas públicas: /, /tienda, /producto/[slug], /carrito, /checkout, /cuenta
│   │   ├── (auth)/                 # /login, /registro, /recuperar-clave
│   │   ├── admin/                  # Panel protegido: /admin, /admin/productos, /admin/stock, /admin/promociones, /admin/pedidos, /admin/configuracion
│   │   ├── api/webhooks/           # Webhooks verificados de pasarela de pago
│   │   ├── layout.tsx              # Fuentes, metadata SEO, providers
│   │   └── globals.css             # Tokens de identidad Brenki (Tailwind v4)
│   ├── components/
│   │   ├── ui/                     # Primitivos accesibles (shadcn/ui + Radix)
│   │   ├── store/                  # Navbar, ProductCard, BrenkiCareLabel, CartDrawer, Filters
│   │   ├── admin/                  # ProductForm, QuickStockTable, OrderStatusBadge, PromoForm
│   │   └── shared/                 # BrandLogo, PriceDisplay, AccessibleModal
│   ├── actions/                    # Next.js Server Actions (catalog, cart, checkout, account, admin)
│   ├── lib/
│   │   ├── supabase/               # client.ts, server.ts, middleware.ts, admin-guard.ts
│   │   ├── payments/               # Provider interface + PayPhoneAdapter + BankTransferAdapter
│   │   ├── validators/             # Esquemas Zod reutilizables (product, address, checkout, promo)
│   │   └── utils/                  # formatCurrencyUSD, pricingCalculator, whatsappLink
│   └── types/
│       ├── database.types.ts       # Autogenerado vía Supabase MCP
│       └── domain.ts               # Tipos de negocio y ActionResult<T>
└── PLANIFICACION_Y_MEMORIA.md      # Este documento (SSOT + memoria viva)
```

### 8.2 Buenas Prácticas y Convenciones de Código
- **Idioma del código**: Nombres de archivos, variables, funciones y tipos en **inglés estándar**; **comentarios del código (JSDoc e inline), textos visibles de UI, validaciones al usuario y documentación en español claro** *(confirmado por el dueño para facilitar mantenimiento manual futuro)*.
- **Comentarios útiles para mantenimiento futuro**:
  - JSDoc breve en funciones críticas (cálculos de precios/descuentos, guards de autenticación, webhooks de pago, llamadas RPC de inventario).
  - Comentarios inline enfocados en el **"por qué"** (reglas de negocio de Ecuador, prevención de race conditions, razones de seguridad), nunca comentando lo obvio.
- **Tipado estricto y manejo de errores**:
  - `strict: true` en `tsconfig.json`; prohibido `any` implícito o silenciamiento de errores.
  - Todas las Server Actions retornan un contrato uniforme `ActionResult<T>` (`{ ok: true, data }` | `{ ok: false, error: { code, message, fieldErrors? } }`).
- **Commits y Ramas**:
  - Conventional Commits: `feat:`, `fix:`, `security:`, `a11y:`, `refactor:`, `test:`, `docs:`, `chore:`.
  - Ramas cortas (`feat/catalog-filters`, `fix/stock-race-condition`) que se fusionan a `main` solo tras pasar CI.

---

## 9. Arquitectura de Equipo de Agentes (Desarrollo, QA y Corrección de Errores)

Durante todas las fases de implementación trabajaremos bajo un esquema multi-agente especializado para dividir el trabajo, revisar código de forma cruzada y detectar/corregir errores antes de llegar a producción:

| Rol del Agente | Tipo / Herramienta | Responsabilidades Clave |
| :--- | :--- | :--- |
| **1. Arquitecto & Coordinador** | Agente Principal | Mantiene `PLANIFICACION_Y_MEMORIA.md`, gestiona Supabase MCP (migraciones, RLS, tipos), coordina tareas e integra entregas. |
| **2. Especialista UI/UX & Accesibilidad** | Subagente dedicado (`ui-builder`) | Construye páginas y componentes con la identidad Brenki, responsive mobile-first y cumplimiento WCAG 2.1 AA. |
| **3. Especialista Backend, Datos & Pagos** | Subagente dedicado (`backend-builder`) | Implementa Server Actions, esquemas Zod, sincronización de carrito, lógica de cupones/stock y adaptadores de pago. |
| **4. Auditor de Seguridad & QA** | Subagente dedicado (`security-qa`) | Revisa políticas RLS, busca fallos OWASP, escribe y ejecuta tests Vitest + Playwright y verifica que `/admin` sea impenetrable. |
| **5. Verificador Visual E2E** | Subagente `browser` | Abre la aplicación real en móvil (`390×844`) y desktop (`1440×900`), verifica flujos completos (registro, carrito, compra, admin) y detecta bugs visuales o de contraste. |

**Ciclo de Detección y Corrección de Errores por Fase**:
1. Construcción modular (`ui-builder` + `backend-builder`).
2. Verificación automática (`lint` + `typecheck` + `Vitest` + Supabase `get_advisors`).
3. Auditoría cruzada (`security-qa` + verificación visual con `browser`).
4. Corrección inmediata de cualquier hallazgo hasta obtener cero errores críticos.
5. Actualización de este documento y merge a `main` (despliegue automático).

---

## 10. Roadmap por Fases y Checklist de Progreso (Memoria Viva)

### Fase 0 — Preparación, Entorno, MCP y CI/CD
- [x] Confirmar decisiones de la Sección 11 (Supabase nuevo, Vercel+GitHub, PayPhone+Transferencia, comentarios en español, plan gratuito).
- [x] Configurar autenticación del servidor MCP de **Supabase** (`SUPABASE_ACCESS_TOKEN`) y conectar proyecto `BrenkiShop` (`ztdjsxvbckrdwhbsvzuh`, `us-east-1`).
- [x] Inicializar repositorio Git local en `main` con `.gitignore` seguro (incluyendo `.env*`, permitiendo `!.env.example`) y `.vercelignore`.
- [x] Subir rama `main` al repositorio remoto en GitHub (`benjiegonzalez94/brenki-shop`) y vincular a **Vercel** (`prj_AeH5nz9azN55FR5mSze0DANcTCkR`) para despliegue automático en `main` y Preview Deployments en PRs.
- [x] Inicializar proyecto Next.js `16.4.6` (App Router + TypeScript strict + Tailwind v4 + Supabase SSR + Zod + Vitest + cabeceras OWASP + `src/proxy.ts` + portada editorial Brenki).
- [x] Optimizar logos de `Negro/`, `Blanco/` y `Publicidad/` en `public/brand/` + generar favicons (`src/app/icon.png`, `src/app/apple-icon.png`).
- [x] Configurar GitHub Actions (`.github/workflows/ci.yml`) con lint, typecheck (`next typegen && tsc --noEmit`), tests Vitest y build.
- [x] Auditoría integral del equipo (`security-qa`): 5 hallazgos ALTO y 8 MEDIO corregidos; `lint`, `typecheck`, `test` y `build` en verde.

### Fase 1 — Base de Datos, Seguridad RLS y Seed Inicial (vía Supabase MCP)
- [x] Aplicar migración base de esquema (`profiles`, `addresses`, `brands`, `categories`, `products`, `product_variants`, `product_images`, `favorites`, `cart_items`, `promotions`, `orders`, `order_items`, `inventory_logs`, `store_settings`, `audit_logs`).
- [x] Implementar triggers (`handle_new_user`, `set_updated_at`, `normalize_promotion_fields`, `prevent_profile_privilege_escalation`) y RPCs atómicas (`create_order_atomic`, `cancel_order_and_restore_stock`, `adjust_variant_stock`).
- [x] Aplicar políticas RLS estrictas en el 100% de las 15 tablas + endurecimiento de privilegios `EXECUTE` (`20261129000003_harden_definer_privileges.sql`).
- [x] Crear buckets de Supabase Storage (`product-images` público lectura / admin escritura; `payment-proofs` privado con políticas por dueño/admin).
- [x] Ejecutar `get_issues` (`security`, `performance` y `health`) en Supabase MCP y resolver alertas de exposición anónima (`0028` = 0, `function_search_path_mutable` = 0, `auth_rls_initplan` = 0, `multiple_permissive_policies` = 0, `unindexed_foreign_keys` = 0).
- [x] Generar `src/types/database.types.ts` mediante MCP y tipar `createBrowserClient<Database>` / `createServerClient<Database>`.
- [x] Cargar seed inicial en Supabase: marca `Brenki`, 3 categorías, producto `Camiseta Oversize Básica Brenki` (40 variantes, 400 unidades en stock, 40 asientos en `inventory_logs`) y 4 `store_settings` para Manta/Ecuador.

### Fase 2 — Sistema de Diseño Brenki y Storefront Público
- [x] Configurar tokens de color, fuentes (`Space Grotesk`, `Plus Jakarta Sans`, `JetBrains Mono`) y utilidades matemáticas de luminancia WCAG 2.1 AA (`color-swatch-utils.ts`).
- [x] Construir layout adaptativo (barra de anuncios, Navbar con enlace a `/tienda` y menú móvil accesible en 320px, Footer oscuro con identidad y WhatsApp `@brenki.ec`).
- [x] Construir Home editorial minimalista con sección de **Destacados en Tienda** conectada a Supabase (`<Suspense>` + `'use cache'`).
- [x] Construir catálogo `/tienda` con búsqueda sin tildes y filtros combinables (categoría, marca, color, talla, precio, stock y ordenamiento) + drawer modal accesible en móvil.
- [x] Construir página de producto `/producto/[slug]` con galería táctil, selector de variantes en tiempo real (`Color × Talla`, SKU, stock), tabla de medidas oversize en cm y **Ficha Técnica estilo Etiqueta Brenki**.

### Fase 3 — Autenticación, Perfiles de Cliente, Favoritos y Carrito Persistente
- [x] Implementar Auth SSR (`/login`, `/registro`, `/recuperar-clave`, `/actualizar-clave`, `/auth/callback` con PKCE/OTP y protección anti Open Redirect).
- [x] Implementar Carrito híbrido (`localStorage` → fusión automática con `cart_items` en Supabase al iniciar sesión) + `CartDrawer` accesible + vista `/carrito`.
- [x] Implementar Favoritos sincronizados (`/favoritos` híbrido + `/cuenta/favoritos` + `FavoriteToggleButton` en tarjetas y PDP).
- [x] Implementar Perfil de Cliente (`/cuenta`): datos personales (teléfono y cédula/RUC Ecuador), libreta de direcciones (24 provincias + referencia obligatoria en `/cuenta/direcciones`) e historial de pedidos con cancelación atómica en `/cuenta/pedidos`.

### Fase 4 — Panel de Administración (`/admin`)
- [x] Implementar triple protección de acceso admin (`src/proxy.ts`, `requireAdmin()` / `requireAdminPage()` y RLS).
- [x] Construir Dashboard `/admin` con métricas de ventas, pedidos pendientes y alertas de stock bajo.
- [x] Construir CRUD completo de Productos, Variantes (`Color × Talla`) y subida de Imágenes a `product-images` en `/admin/productos`.
- [x] Construir vista de **Control Rápido de Stock** en `/admin/stock` (móvil y desktop) + historial `inventory_logs`.
- [x] Construir módulo de **Promociones y Cupones** en `/admin/promociones` (porcentaje, monto fijo, envío gratis, vigencias y límites).
- [x] Construir módulo de **Gestión de Pedidos** en `/admin/pedidos` (visor seguro Signed URL de comprobantes, estados, guía de envío, cancelación atómica y botón rápido WhatsApp).
- [x] Construir gestión de Categorías, Marcas y Configuración de Tienda (envíos, IVA Ecuador, bancos, banner) en `/admin/configuracion`.

### Fase 5 — Checkout, Pagos Seguros Ecuador y Notificaciones
- [x] Construir flujo completo de Checkout (`/checkout`) con recálculo 100% server-side, validación de cupones en vivo y uso de `create_order_atomic`.
- [x] Implementar método de **Transferencia Bancaria Ecuador** con carga validada de comprobante en bucket privado `payment-proofs` y RPC `submit_bank_transfer_proof` (`20261130000004_bank_transfer_proof_rpc.sql`).
- [x] Integrar adaptador de **PayPhone Ecuador** (`src/lib/payments/payphone.ts` + `/checkout/payphone/retorno` con confirmación servidor-a-servidor idempotente y degradación elegante si aún no se cargan credenciales).
- [x] Configurar correos transaccionales con Resend (`src/lib/email/resend.ts`, plantilla HTML minimalista Brenki no bloqueante).

### Fase 6 — Auditoría Integral, Pruebas E2E y Despliegue a Producción
- [x] Auditoría de seguridad completa (`security-qa` + Supabase Advisors `get_issues`): 0 errores críticos, 0 exposición anónima (`0028` = 0), cabeceras OWASP/CSP, validación Zod y triple protección `/admin`.
- [x] Pruebas automatizadas Vitest: **10 suites / 96 tests PASS**, `eslint` 0 warnings, `next typegen && tsc --noEmit` 0 errores, `next build` 27/27 rutas Static/PPR.
- [x] Auditoría visual y funcional en vivo en producción (`browser` sobre `https://brenki-shop.vercel.app`): verificados `/`, `/tienda`, `/producto/camiseta-oversize-basica-brenki` + `CartDrawer`, redirección `/admin` → `/login?next=%2Fadmin`, y vista móvil `390×844` sin desbordamiento horizontal ni errores de consola.
- [x] Despliegue automático continuo `main` → producción verificado en Vercel (`dpl_13dGjCkicqjJteR221HYHMG7KJf3`, `READY`).
- [ ] *(Acción opcional del dueño)* Crear cuenta en `/registro` para asignar `role = 'admin'`, conectar dominio propio (`brenki.ec`) y añadir llaves `PAYPHONE_*` / `RESEND_*` en Vercel cuando las active.

---

## 11. Decisiones del Dueño (Confirmadas)

| # | Decisión | Elección Confirmada | Estado |
| :-: | :--- | :--- | :--- |
| 1 | **Proyecto Supabase & MCP** | Crear proyecto nuevo `brenki-shop` vía Supabase MCP (pendiente configurar `SUPABASE_ACCESS_TOKEN`) | Confirmado |
| 2 | **Hosting y CI/CD desde `main`** | **Vercel** + GitHub (plugin Vercel instalado, despliegue automático en `main` y previews en PRs) | Confirmado |
| 3 | **Pasarela de pagos Ecuador** | **PayPhone** (tarjetas/app Ecuador) + **Transferencia Bancaria** (comprobante en bucket privado) | Confirmado |
| 4 | **Idioma de comentarios en código** | Sintaxis e identificadores en inglés estándar; **comentarios del código, UI y documentación en español** | Confirmado |
| 5 | **Dominio y Facturación** | Empezar 100% gratuito (`*.vercel.app` + plan gratuito Supabase + comprobante interno de orden) | Confirmado |

---

## 12. Bitácora de Memoria y Avances (Changelog de Sesiones)

| Fecha | Fase | Resumen de Avances | Artefactos / Cambios | Decisiones / Notas Clave |
| :--- | :--- | :--- | :--- | :--- |
| 2026-11-29 | Planificación | Inspección completa de 23 archivos de identidad (`Blanco/`, `Negro/`, `Identidad/`, `Etiquetas Brenki Nuevas/`, `Publicidad/`), verificación de entorno local (Node v24, Git) y estado de Supabase MCP. Creación del plan maestro y memoria viva. | `PLANIFICACION_Y_MEMORIA.md` | Paleta completa extraída con ajuste AA (`#595959` para texto secundario); Supabase MCP requiere configurar `SUPABASE_ACCESS_TOKEN`; primer producto real identificado (*Oversize Básica*, 10 colores, S–XL). |
| 2026-11-29 | Fase 0 (Local + Auditoría) | Scaffold Next.js 16.4.6 + Tailwind v4 + optimización de logos (`public/brand/*.webp` + favicons) + equipo multi-agente (`backend-builder`, `ui-builder`, `security-qa`). Implementados headers OWASP/CSP, `src/proxy.ts` Next.js 16, helpers USD centavos/WhatsApp, CI GitHub Actions y portada minimalista Brenki con `<BrenkiCareLabel />` y 10 swatches WCAG AA. | `next.config.ts`, `src/proxy.ts`, `src/lib/*`, `src/components/*`, `src/app/*`, `.github/workflows/ci.yml`, `scripts/optimize-brand-assets.mjs`, `public/brand/*` | Auditoría `security-qa` corrigió Open Redirect (`/\evil.com`), cache poisoning en `@supabase/ssr`, `next typegen` en CI y contraste AA en Café/Olivo/Arena. Verificado: `lint` PASS, `typecheck` PASS, `test` 28/28 PASS, `build` PASS. Git local inicializado en `main`. |
| 2026-11-29 | Fase 0 (CI/CD Live) | Rama `main` subida a GitHub (`benjiegonzalez94/brenki-shop`), proyecto creado en Vercel (`prj_AeH5nz9azN55FR5mSze0DANcTCkR`) y primer despliegue en producción **READY** en `https://brenki-shop.vercel.app`. | `PLANIFICACION_Y_MEMORIA.md`, GitHub `main`, Vercel production (`NEXT_PUBLIC_APP_URL`) | Despliegue automático `main` → producción operativo (37s). Pendiente elegir estrategia para Supabase (cuenta gratuita actual ya tiene 2/2 BD activas) y configurar `SUPABASE_ACCESS_TOKEN`. |
| 2026-11-29 | Fase 1 (SQL preparado y auditado) | Token de la cuenta dedicada `Brenki Shop` guardado en `~/.gemini/config/mcp_config.json`. Creadas y auditadas las 2 migraciones SQL completas de Fase 1 (15 tablas, 21 índices, 8 funciones `SET search_path = ''`, 64 políticas RLS, 2 buckets y seed de 40 variantes de *Brenki Basics*) + suite `domain-sql-alignment.test.ts` (34/34 tests PASS). | `supabase/migrations/20261129000001_initial_schema_and_rls.sql`, `supabase/migrations/20261129000002_storage_and_seed.sql`, `src/types/domain.ts`, `src/types/domain-sql-alignment.test.ts` | Auditoría pentester `security-qa` aprobó en verde (cero alertas `0025_public_bucket_allows_listing`, `REVOKE ALL` en funciones y bloqueo anti-doble-clic). Pendiente Refresh del servidor MCP `supabase` para aplicar en la nube. |
| 2026-11-29 | Fase 1 (Aplicada en Supabase + Vercel) | MCP de Supabase conectado a `BrenkiShop` (`ztdjsxvbckrdwhbsvzuh`, `us-east-1`, PG 17). Aplicadas 3 migraciones (`initial_schema_and_rls`, `storage_and_seed`, `harden_definer_privileges`), verificado 15/15 tablas con RLS, 40 variantes seed, `get_issues` limpio de exposición anónima, autogenerado `src/types/database.types.ts` y sincronizadas `NEXT_PUBLIC_SUPABASE_URL` + `NEXT_PUBLIC_SUPABASE_ANON_KEY` en Vercel y `.env.local`. | `supabase/migrations/20261129000003_harden_definer_privileges.sql`, `src/types/database.types.ts`, `src/lib/supabase/client.ts`, `src/lib/supabase/server.ts`, Vercel Env Vars | Fases 0 y 1 cerradas al 100%. Siguiente paso: Fase 2 (Storefront público conectado a Supabase). |
| 2026-11-29 | Fase 2 (Storefront Público en Vivo) | Implementado catálogo dinámico `/tienda` y detalle `/producto/[slug]` con Next.js 16 Cache Components (`'use cache'` + PPR `<Suspense>`), cliente público stateless (`src/lib/supabase/public.ts`), motor de filtros/facetas (`src/lib/catalog/*`), guía de medidas oversize en cm, validación de orígenes de imagen Supabase y luminancia matemática WCAG 2.1 AA. | `src/types/catalog.ts`, `src/lib/supabase/public.ts`, `src/lib/catalog/*`, `src/components/store/*`, `src/app/tienda/page.tsx`, `src/app/producto/[slug]/*` | Auditado por `security-qa`: 7 suites / 57 tests PASS, `lint` PASS, `typecheck` PASS, `build` PASS (con y sin env vars para CI). Desplegado automáticamente a `https://brenki-shop.vercel.app`. |
| 2026-11-30 | Fase 3 (Auth, Carrito Híbrido, Favoritos y `/cuenta`) | Implementados Auth SSR (`/login`, `/registro`, `/recuperar-clave`, `/actualizar-clave`, `/auth/callback`), Server Actions con Zod (`src/actions/*`, `src/lib/validators/*`), proveedor híbrido `ShopSessionProvider` (`localStorage` ↔ Supabase), `CartDrawer`, `/carrito`, `/favoritos` y panel `/cuenta` (perfil, libreta de direcciones de las 24 provincias de Ecuador e historial de pedidos con cancelación atómica). | `src/types/account.ts`, `src/lib/validators/*`, `src/actions/*`, `src/app/auth/callback/route.ts`, `src/app/(auth)/*`, `src/app/cuenta/*`, `src/app/carrito/page.tsx`, `src/app/favoritos/page.tsx`, `src/components/providers/*`, `src/components/account/*`, `src/components/store/cart-drawer.tsx` | Verificado: `lint` PASS (0 warnings), `typecheck` PASS, **8 suites / 72 tests PASS**, `next build` PASS (18/18 rutas Static/PPR). Desplegado automáticamente en `https://brenki-shop.vercel.app`. |
| 2026-11-30 | Fase 4 (Panel de Administración `/admin`) | Implementado panel `/admin` completo con triple protección (`proxy.ts` + `requireAdmin()` + RLS), Dashboard KPIs, CRUD de productos/variantes/imágenes (`product-images`), control rápido de stock (`adjust_variant_stock` + `inventory_logs`), promociones/cupones, gestión de pedidos con visor seguro de comprobantes (`payment-proofs` Signed URL 60s) y configuración de tienda/marcas/categorías. | `src/types/admin.ts`, `src/lib/supabase/admin-guard.ts`, `src/lib/validators/admin*`, `src/actions/admin-*.ts`, `src/app/admin/**`, `src/components/admin/**` | Verificado: `lint` PASS (0 warnings), `typecheck` PASS, **9 suites / 86 tests PASS**, `next build` PASS (24/24 rutas Static/PPR). Desplegado automáticamente en `https://brenki-shop.vercel.app`. |
| 2026-11-30 | Fase 5 (Checkout Atómico, Transferencia y PayPhone) | Aplicada migración `submit_bank_transfer_proof` vía Supabase MCP. Implementados `/checkout` atómico (`create_order_atomic`), validación de cupones, carga de comprobantes a bucket privado `payment-proofs`, `/checkout/confirmacion/[orderId]`, adaptador PayPhone (`/checkout/payphone/retorno` idempotente) y correos Resend, más CTAs conectados desde `CartDrawer` y `/carrito`. | `supabase/migrations/20261130000004_bank_transfer_proof_rpc.sql`, `src/types/checkout.ts`, `src/lib/validators/checkout*`, `src/lib/payments/payphone.ts`, `src/lib/email/resend.ts`, `src/actions/checkout.ts`, `src/app/checkout/**`, `src/components/checkout/**` | Verificado: `lint` PASS (0 warnings), `typecheck` PASS, **10 suites / 96 tests PASS**, `next build` PASS (27/27 rutas Static/PPR). Desplegado automáticamente en `https://brenki-shop.vercel.app`. |
| 2026-11-30 | Fase 6 (Verificación Final y Lanzamiento) | Verificado despliegue `READY` en Vercel (`dpl_13dGjCkicqjJteR221HYHMG7KJf3`), auditoría `get_issues` en Supabase (0 críticos, 0 exposición anónima) y auditoría visual E2E en navegador real (`browser`) en escritorio y móvil `390×844` sobre `https://brenki-shop.vercel.app` (0 errores de consola, 0 overflow). | `PLANIFICACION_Y_MEMORIA.md` | **Lanzamiento completado al 100%**. Listo para registrar al dueño como `admin` y recibir pedidos reales. |
