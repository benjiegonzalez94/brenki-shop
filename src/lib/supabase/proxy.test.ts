import { describe, expect, it } from "vitest";

import { isProtectedPath, isSafeRelativePath } from "@/lib/supabase/proxy";

describe("isSafeRelativePath (protección contra Open Redirect CWE-601)", () => {
  it("acepta rutas relativas válidas del mismo origen", () => {
    expect(isSafeRelativePath("/")).toBe(true);
    expect(isSafeRelativePath("/cuenta")).toBe(true);
    expect(isSafeRelativePath("/cuenta/pedidos")).toBe(true);
    expect(isSafeRelativePath("/admin/productos?pagina=2")).toBe(true);
    expect(isSafeRelativePath("/cuenta/perfil#direcciones")).toBe(true);
  });

  it("bloquea redirecciones externas con doble barra o barra invertida", () => {
    expect(isSafeRelativePath("//evil.com")).toBe(false);
    expect(isSafeRelativePath("///evil.com")).toBe(false);
    expect(isSafeRelativePath("/\\evil.com")).toBe(false);
    expect(isSafeRelativePath("/\\/evil.com")).toBe(false);
    expect(isSafeRelativePath("\\evil.com")).toBe(false);
  });

  it("bloquea esquemas absolutos, caracteres de control y espacios manipulados", () => {
    expect(isSafeRelativePath("")).toBe(false);
    expect(isSafeRelativePath("   ")).toBe(false);
    expect(isSafeRelativePath(" /cuenta")).toBe(false);
    expect(isSafeRelativePath("/cuenta ")).toBe(false);
    expect(isSafeRelativePath("cuenta")).toBe(false);
    expect(isSafeRelativePath("https://evil.com/cuenta")).toBe(false);
    expect(isSafeRelativePath("http://evil.com")).toBe(false);
    expect(isSafeRelativePath("javascript:alert(1)")).toBe(false);
    expect(isSafeRelativePath("/\t/evil.com")).toBe(false);
    expect(isSafeRelativePath("/\n/evil.com")).toBe(false);
    expect(isSafeRelativePath("/\r/evil.com")).toBe(false);
    expect(isSafeRelativePath("/cuenta\r\nSet-Cookie: a=b")).toBe(false);
    expect(isSafeRelativePath("/cuenta\0")).toBe(false);
  });
});

describe("isProtectedPath", () => {
  it("detecta rutas privadas y administrativas incluso con variaciones de mayúsculas", () => {
    expect(isProtectedPath("/cuenta")).toBe(true);
    expect(isProtectedPath("/cuenta/pedidos")).toBe(true);
    expect(isProtectedPath("/CUENTA/perfil")).toBe(true);
    expect(isProtectedPath("/admin")).toBe(true);
    expect(isProtectedPath("/admin/inventario")).toBe(true);
    expect(isProtectedPath("/Admin/Usuarios")).toBe(true);
  });

  it("permite rutas públicas y evita falsos positivos por prefijo parcial", () => {
    expect(isProtectedPath("/")).toBe(false);
    expect(isProtectedPath("/login")).toBe(false);
    expect(isProtectedPath("/cuentanos")).toBe(false);
    expect(isProtectedPath("/administracion-publica")).toBe(false);
    expect(isProtectedPath("/productos/camiseta-oversize")).toBe(false);
  });
});
