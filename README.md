# BRENKI SHOP — Tienda Oficial (Manta, Ecuador)

Aplicación web de comercio electrónico minimalista, adaptativa y accesible (WCAG 2.1 AA) para **Brenki** (`@brenki.ec`), desarrollada con **Next.js 16 (App Router)**, **React 19**, **TypeScript**, **Tailwind CSS v4** y **Supabase**.

## Documentación y Memoria de Proyecto
Toda la planificación, sistema de diseño, arquitectura de base de datos, seguridad, equipo de agentes y bitácora de avances vive en [`PLANIFICACION_Y_MEMORIA.md`](./PLANIFICACION_Y_MEMORIA.md).

## Requisitos Previos
- Node.js `>= 24`
- Cuenta y proyecto en **Supabase**
- Cuenta en **Vercel** conectada a GitHub para despliegues automáticos desde `main`

## Configuración Local
1. Instala las dependencias:
   ```bash
   npm install
   ```
2. Copia la plantilla de variables de entorno y completa tus credenciales (nunca subas `.env.local` a Git):
   ```bash
   cp .env.example .env.local
   ```
3. Inicia el servidor de desarrollo:
   ```bash
   npm run dev
   ```
4. Abre [http://localhost:3000](http://localhost:3000) en tu navegador.

## Scripts Disponibles
- `npm run dev` — Servidor local de desarrollo (Turbopack).
- `npm run build` — Compilación de producción.
- `npm run lint` — Verificación de reglas ESLint.
- `npm run typecheck` — Generación de tipos Next.js + validación estricta TypeScript.
- `npm run test` — Ejecuta la suite de pruebas unitarias con Vitest.
- `npm run check` — Ejecuta lint, typecheck y pruebas en conjunto.
- `node scripts/optimize-brand-assets.mjs` — Reoptimiza los logos maestros hacia `public/brand/` y los favicons oficiales.
