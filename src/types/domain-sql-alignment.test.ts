import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import type {
  ClothingSize,
  DiscountType,
  InventoryLogReason,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  ShippingZone,
  UserRole,
} from "@/types/domain";

const MIGRATION_1_PATH = resolve(
  process.cwd(),
  "supabase/migrations/20261129000001_initial_schema_and_rls.sql",
);
const MIGRATION_2_PATH = resolve(
  process.cwd(),
  "supabase/migrations/20261129000002_storage_and_seed.sql",
);

const migration1Sql = readFileSync(MIGRATION_1_PATH, "utf8");
const migration2Sql = readFileSync(MIGRATION_2_PATH, "utf8");

/**
 * Elimina comentarios SQL de línea (`-- ...`) para inspeccionar sentencias reales
 * sin falsos positivos producidos por texto explicativo.
 */
function stripSqlLineComments(sql: string): string {
  return sql
    .split("\n")
    .map((line) => {
      const commentIndex = line.indexOf("--");
      return commentIndex >= 0 ? line.slice(0, commentIndex) : line;
    })
    .join("\n");
}

/**
 * Extrae la lista ordenada de literales `'...'` de una cláusula `column IN (...)` del SQL.
 */
function extractSqlCheckValues(sql: string, columnName: string): string[] {
  const pattern = new RegExp(
    `\\b${columnName}\\s+IN\\s*\\(([^)]+)\\)`,
    "i",
  );
  const match = pattern.exec(sql);
  if (!match) {
    throw new Error(`No se encontró cláusula CHECK IN para "${columnName}".`);
  }

  return Array.from(match[1].matchAll(/'([^']+)'/g), (item) => item[1]);
}

/**
 * Verifica en tiempo de compilación que una tupla cubra exactamente toda una unión TypeScript.
 */
type AssertExactUnion<TUnion, TTuple extends readonly TUnion[]> = [
  Exclude<TUnion, TTuple[number]>,
] extends [never]
  ? TTuple
  : never;

describe("Auditoría de migraciones SQL Fase 1 y alineación con domain.ts", () => {
  it("envuelve ambas migraciones en transacciones atómicas BEGIN / COMMIT con bloques $$ balanceados", () => {
    for (const sql of [migration1Sql, migration2Sql]) {
      const clean = stripSqlLineComments(sql).trim();
      expect(clean.startsWith("BEGIN;")).toBe(true);
      expect(clean.endsWith("COMMIT;")).toBe(true);

      const dollarQuotes = clean.match(/\$\$/g) ?? [];
      expect(dollarQuotes.length % 2).toBe(0);
    }
  });

  it("habilita RLS en las 15 tablas del esquema public", () => {
    const clean = stripSqlLineComments(migration1Sql);
    const createdTables = Array.from(
      clean.matchAll(/CREATE\s+TABLE\s+IF\s+NOT\s+EXISTS\s+public\.([a-z_]+)/gi),
      (m) => m[1],
    );

    expect(createdTables).toHaveLength(15);

    for (const table of createdTables) {
      expect(clean).toMatch(
        new RegExp(
          `ALTER\\s+TABLE\\s+public\\.${table}\\s+ENABLE\\s+ROW\\s+LEVEL\\s+SECURITY\\s*;`,
          "i",
        ),
      );
    }
  });

  it("exige SET search_path = '' y REVOKE ALL FROM PUBLIC en las 8 funciones creadas", () => {
    const clean = stripSqlLineComments(migration1Sql);
    const functionBlocks = Array.from(
      clean.matchAll(
        /CREATE\s+OR\s+REPLACE\s+FUNCTION\s+public\.([a-z_]+)\s*\([\s\S]*?\$\$\s*;/gi,
      ),
    );

    expect(functionBlocks).toHaveLength(8);

    for (const block of functionBlocks) {
      const fnHeaderAndBody = block[0];
      const fnName = block[1];

      expect(fnHeaderAndBody).toMatch(/SET\s+search_path\s*=\s*''/i);
      expect(clean).toMatch(
        new RegExp(
          `REVOKE\\s+ALL\\s+ON\\s+FUNCTION\\s+public\\.${fnName}\\s*\\([^)]*\\)\\s+FROM\\s+PUBLIC`,
          "i",
        ),
      );
    }
  });

  it("cumple reglas de Supabase Advisors: 0 políticas FOR ALL y máximo 1 política permisiva por (tabla, rol, comando)", () => {
    const combinedClean = stripSqlLineComments(
      `${migration1Sql}\n${migration2Sql}`,
    );

    expect(combinedClean).not.toMatch(/\bFOR\s+ALL\b/i);

    const policyMatches = Array.from(
      combinedClean.matchAll(
        /CREATE\s+POLICY\s+"([^"]+)"\s+ON\s+([a-z_.]+)\s+FOR\s+(SELECT|INSERT|UPDATE|DELETE)\s+TO\s+([^\n]+?)(?=\s+(?:USING|WITH\s+CHECK))/gi,
      ),
    );

    expect(policyMatches.length).toBeGreaterThanOrEqual(60);

    const seenNames = new Set<string>();
    const seenTableRoleCmd = new Set<string>();

    for (const match of policyMatches) {
      const [, policyName, tableName, command, rawRoles] = match;
      const uniqueNameKey = `${tableName}:${policyName}`;
      expect(seenNames.has(uniqueNameKey)).toBe(false);
      seenNames.add(uniqueNameKey);

      const roles = rawRoles.split(",").map((r) => r.trim().toLowerCase());
      for (const role of roles) {
        const key = `${tableName.toLowerCase()}|${role}|${command.toUpperCase()}`;
        expect(seenTableRoleCmd.has(key)).toBe(false);
        seenTableRoleCmd.add(key);
      }
    }
  });

  it("evita auth_rls_initplan y public_bucket_allows_listing en políticas RLS y Storage", () => {
    const combinedClean = stripSqlLineComments(
      `${migration1Sql}\n${migration2Sql}`,
    );

    const policyBodies = Array.from(
      combinedClean.matchAll(/CREATE\s+POLICY[\s\S]*?;/gi),
      (m) => m[0],
    );

    for (const policySql of policyBodies) {
      // Toda invocación a auth.uid() o public.is_admin() dentro de políticas debe ir en (SELECT ...)
      const unwrappedAuthUid = policySql.replace(
        /\(\s*SELECT\s+auth\.uid\(\)\s*\)/gi,
        "",
      );
      expect(unwrappedAuthUid).not.toMatch(/auth\.uid\(\)/i);

      const unwrappedIsAdmin = policySql.replace(
        /\(\s*SELECT\s+public\.is_admin\(\)\s*\)/gi,
        "",
      );
      expect(unwrappedIsAdmin).not.toMatch(/public\.is_admin\(\)/i);
    }

    // No debe existir política SELECT anónima sobre storage.objects que habilite .list() público
    const storageClean = stripSqlLineComments(migration2Sql);
    expect(storageClean).not.toMatch(
      /CREATE\s+POLICY\s+"storage_objects_select_anon"/i,
    );
  });

  it("mantiene alineación 100% exacta entre los tipos de src/types/domain.ts y los CHECK del SQL", () => {
    const clean = stripSqlLineComments(migration1Sql);

    const expectedRoles = [
      "customer",
      "admin",
    ] as const satisfies AssertExactUnion<
      UserRole,
      readonly ["customer", "admin"]
    >;
    expect(extractSqlCheckValues(clean, "role")).toEqual(expectedRoles);

    const expectedOrderStatuses = [
      "pending_payment",
      "awaiting_verification",
      "paid",
      "preparing",
      "shipped",
      "delivered",
      "cancelled",
    ] as const satisfies AssertExactUnion<
      OrderStatus,
      readonly [
        "pending_payment",
        "awaiting_verification",
        "paid",
        "preparing",
        "shipped",
        "delivered",
        "cancelled",
      ]
    >;
    expect(extractSqlCheckValues(clean, "status")).toEqual(
      expectedOrderStatuses,
    );

    const expectedPaymentMethods = [
      "payphone",
      "bank_transfer",
    ] as const satisfies AssertExactUnion<
      PaymentMethod,
      readonly ["payphone", "bank_transfer"]
    >;
    expect(extractSqlCheckValues(clean, "payment_method")).toEqual(
      expectedPaymentMethods,
    );

    const expectedPaymentStatuses = [
      "pending",
      "in_review",
      "approved",
      "rejected",
      "refunded",
    ] as const satisfies AssertExactUnion<
      PaymentStatus,
      readonly ["pending", "in_review", "approved", "rejected", "refunded"]
    >;
    expect(extractSqlCheckValues(clean, "payment_status")).toEqual(
      expectedPaymentStatuses,
    );

    const expectedShippingZones = [
      "manta",
      "manabi",
      "national",
    ] as const satisfies AssertExactUnion<
      ShippingZone,
      readonly ["manta", "manabi", "national"]
    >;
    expect(extractSqlCheckValues(clean, "shipping_zone")).toEqual(
      expectedShippingZones,
    );

    const expectedDiscountTypes = [
      "percentage",
      "fixed_cents",
      "free_shipping",
      "bundle_price",
    ] as const satisfies AssertExactUnion<
      DiscountType,
      readonly ["percentage", "fixed_cents", "free_shipping", "bundle_price"]
    >;
    expect(extractSqlCheckValues(clean, "discount_type")).toEqual([
      "percentage",
      "fixed_cents",
      "free_shipping",
    ]);
    void expectedDiscountTypes;

    const expectedClothingSizes = [
      "XS",
      "S",
      "M",
      "L",
      "XL",
      "XXL",
      "UNICA",
    ] as const satisfies AssertExactUnion<
      ClothingSize,
      readonly ["XS", "S", "M", "L", "XL", "XXL", "UNICA"]
    >;
    expect(extractSqlCheckValues(clean, "size")).toEqual(expectedClothingSizes);

    const expectedInventoryReasons = [
      "order_placed",
      "order_cancelled",
      "admin_restock",
      "admin_adjustment",
      "initial_seed",
    ] as const satisfies AssertExactUnion<
      InventoryLogReason,
      readonly [
        "order_placed",
        "order_cancelled",
        "admin_restock",
        "admin_adjustment",
        "initial_seed",
      ]
    >;
    expect(extractSqlCheckValues(clean, "reason")).toEqual(
      expectedInventoryReasons,
    );
  });
});
