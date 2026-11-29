/**
 * Script de optimización de recursos de marca Brenki.
 * Convierte los logos maestros de alta resolución (Blanco/, Negro/, Publicidad/)
 * en versiones ligeras WebP dentro de public/brand/ y genera los favicons oficiales.
 *
 * Uso: node scripts/optimize-brand-assets.mjs
 */

import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";

const ROOT_DIR = process.cwd();
const OUTPUT_DIR = path.join(ROOT_DIR, "public", "brand");

// Lista de recursos maestros a optimizar sin modificar los archivos originales
const ASSET_JOBS = [
  { src: "Negro/LetraBrenki.png", dest: "logo-wordmark-dark.webp", resize: { width: 640 }, lossless: true },
  { src: "Blanco/LetraBrenki.png", dest: "logo-wordmark-light.webp", resize: { width: 640 }, lossless: true },
  { src: "Negro/LogoBrenki.png", dest: "logo-flame-dark.webp", resize: { height: 512 }, lossless: true },
  { src: "Blanco/LogoBrenki.png", dest: "logo-flame-light.webp", resize: { height: 512 }, lossless: true },
  { src: "Negro/FullBrenki.png", dest: "logo-full-dark.webp", resize: { height: 640 }, lossless: true },
  { src: "Blanco/FullBrenki.png", dest: "logo-full-light.webp", resize: { height: 640 }, lossless: true },
  { src: "Negro/RoundBrenki.png", dest: "logo-round-dark.webp", resize: { width: 512, height: 512, fit: "contain" }, lossless: true },
  { src: "Blanco/RoundBrenki.png", dest: "logo-round-light.webp", resize: { width: 512, height: 512, fit: "contain" }, lossless: true },
  { src: "Publicidad/Brenki Basics.jpg", dest: "brenki-basics-hero.webp", resize: { width: 1200 }, lossless: false },
];

async function generateFavicon(size, innerSize, outputFileName) {
  // Se aplica un fondo #F2F2F2 oficial para mantener contraste alto en pestañas claras y oscuras
  const roundLogoBuffer = await sharp(path.join(ROOT_DIR, "Negro/RoundBrenki.png"))
    .resize(innerSize, innerSize, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .toBuffer();

  await sharp({
    create: {
      width: size,
      height: size,
      channels: 4,
      background: { r: 242, g: 242, b: 242, alpha: 1 },
    },
  })
    .composite([{ input: roundLogoBuffer, gravity: "center" }])
    .png()
    .toFile(path.join(ROOT_DIR, "src", "app", outputFileName));
}

async function main() {
  fs.mkdirSync(OUTPUT_DIR, { recursive: true });

  for (const job of ASSET_JOBS) {
    const sourcePath = path.join(ROOT_DIR, job.src);
    const destPath = path.join(OUTPUT_DIR, job.dest);
    const info = await sharp(sourcePath)
      .resize(job.resize)
      .webp(job.lossless ? { lossless: true } : { quality: 86 })
      .toFile(destPath);

    console.log(`✓ ${job.dest} (${info.width}x${info.height}, ${Math.max(1, Math.round(info.size / 1024))} KB)`);
  }

  await generateFavicon(512, 420, "icon.png");
  await generateFavicon(180, 148, "apple-icon.png");

  // Eliminamos el favicon por defecto de Next.js para usar icon.png de Brenki
  const defaultFaviconPath = path.join(ROOT_DIR, "src", "app", "favicon.ico");
  if (fs.existsSync(defaultFaviconPath)) {
    fs.unlinkSync(defaultFaviconPath);
  }

  console.log("✓ Favicons oficiales de Brenki generados en src/app/icon.png y src/app/apple-icon.png");
}

main().catch((error) => {
  console.error("Error optimizando recursos de marca:", error);
  process.exit(1);
});
