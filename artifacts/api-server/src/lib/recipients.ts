import { sql, asc, eq } from "drizzle-orm";
import { db, whatsappRecipientsTable, type WhatsappRecipient } from "@workspace/db";

// Restaurants that can be selected for a recipient.
export const BRANCHES = ["Cartago", "Escazú", "Pinares de Curridabat", "San Pedro"] as const;
export const ROLES = ["Dueño", "Gerente general", "Gerente de sucursal", "Supervisor", "Otro"] as const;

// The production database is not migrated with drizzle-kit, so the table is
// created on first use (idempotent; matches lib/db/src/schema/whatsapp-recipients.ts).
let ensured: Promise<void> | null = null;
export function ensureRecipientsTable(): Promise<void> {
  ensured ??= db
    .execute(sql`
      CREATE TABLE IF NOT EXISTS whatsapp_recipients (
        id serial PRIMARY KEY,
        name varchar(100) NOT NULL,
        phone varchar(20) NOT NULL CONSTRAINT whatsapp_recipients_phone_unique UNIQUE,
        role varchar(60) NOT NULL,
        all_branches boolean NOT NULL DEFAULT true,
        branches text[] NOT NULL DEFAULT '{}',
        active boolean NOT NULL DEFAULT true,
        created_at timestamptz NOT NULL DEFAULT now()
      )`)
    .then(() => undefined)
    .catch((err) => {
      ensured = null;
      throw err;
    });
  return ensured;
}

/** Digits only; an 8-digit Costa Rican number gets the 506 country code. */
export function normalizePhone(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  return digits.length === 8 ? `506${digits}` : digits;
}

export type RecipientInput = {
  name: string;
  phone: string;
  role: string;
  allBranches: boolean;
  branches: string[];
  active: boolean;
};

export class ValidationError extends Error {}

export function validateRecipient(body: any): RecipientInput {
  const name = typeof body?.name === "string" ? body.name.trim() : "";
  const role = typeof body?.role === "string" ? body.role.trim() : "";
  const phone = normalizePhone(typeof body?.phone === "string" ? body.phone : "");
  const allBranches = body?.allBranches !== false;
  const rawBranches: unknown[] = Array.isArray(body?.branches) ? body.branches : [];
  const branches = [
    ...new Set(
      rawBranches.filter((b): b is string => typeof b === "string" && (BRANCHES as readonly string[]).includes(b)),
    ),
  ];
  const active = body?.active !== false;

  if (!name || name.length > 100) throw new ValidationError("Escribe el nombre (máximo 100 caracteres).");
  if (!role || role.length > 60) throw new ValidationError("Elige el rol.");
  if (phone.length < 10 || phone.length > 15) throw new ValidationError("Número inválido: usa el número con código de país, por ejemplo 50688887777.");
  if (!allBranches && branches.length === 0) throw new ValidationError("Elige al menos un restaurante o marca «Todos los restaurantes».");

  return { name, phone, role, allBranches, branches: allBranches ? [] : branches, active };
}

export async function listRecipients(): Promise<WhatsappRecipient[]> {
  await ensureRecipientsTable();
  return db.select().from(whatsappRecipientsTable).orderBy(asc(whatsappRecipientsTable.name));
}

function isUniqueViolation(err: any) {
  return err?.code === "23505" || err?.cause?.code === "23505";
}

export async function createRecipient(input: RecipientInput): Promise<WhatsappRecipient> {
  await ensureRecipientsTable();
  try {
    const [row] = await db.insert(whatsappRecipientsTable).values(input).returning();
    return row;
  } catch (err) {
    if (isUniqueViolation(err)) throw new ValidationError("Ese número ya está registrado.");
    throw err;
  }
}

export async function updateRecipient(id: number, input: RecipientInput): Promise<WhatsappRecipient | null> {
  await ensureRecipientsTable();
  try {
    const [row] = await db.update(whatsappRecipientsTable).set(input).where(eq(whatsappRecipientsTable.id, id)).returning();
    return row ?? null;
  } catch (err) {
    if (isUniqueViolation(err)) throw new ValidationError("Ese número ya está registrado.");
    throw err;
  }
}

export async function deleteRecipient(id: number): Promise<boolean> {
  await ensureRecipientsTable();
  const rows = await db.delete(whatsappRecipientsTable).where(eq(whatsappRecipientsTable.id, id)).returning({ id: whatsappRecipientsTable.id });
  return rows.length > 0;
}

/** Active recipients for an incident at `branch`. */
export async function recipientsForBranch(branch: string): Promise<string[]> {
  await ensureRecipientsTable();
  const rows = await db
    .select({ phone: whatsappRecipientsTable.phone })
    .from(whatsappRecipientsTable)
    .where(
      sql`${whatsappRecipientsTable.active} AND (${whatsappRecipientsTable.allBranches} OR ${branch} = ANY(${whatsappRecipientsTable.branches}))`,
    );
  return rows.map((r) => r.phone);
}
