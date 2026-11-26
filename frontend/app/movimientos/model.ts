import type { Role } from "../contacts";
import type { currencies } from "../propiedades/model";

export const movementTypes = { Income: "Ingreso", Expense: "Egreso" };
type Currency = keyof typeof currencies;

export type Movement = {
  archivedAt?: string | null;
  archiveReason?: string | null;
  financialMovementId: number;
  movementType: keyof typeof movementTypes;
  movementDate: string;
  concept: string;
  category: string | null;
  amount: number;
  currency: Currency;
  contactId: number | null;
  contactName: string | null;
  contactRoleCode: Role | null;
  paymentMethod: string | null;
  receiptReference: string | null;
  notes: string | null;
};

export type MovementList = {
  rows: Movement[];
  totals: { currency: Currency; income: number; expense: number; difference: number }[];
};

export async function movementRequest<T>(path = "", init?: RequestInit): Promise<T> {
  const response = await fetch("/api/financial-movements" + path, { cache: "no-store", ...init });
  if (response.ok) return response.json();
  if (response.status === 404) throw new Error("El movimiento ya no está disponible.");
  const problem = await response.json().catch(() => null);
  if (problem?.errors) throw new Error(Object.values(problem.errors).flat().join(" "));
  throw new Error(problem?.detail ?? "No se pudo completar la operación. Revisá que la API y SQL Server estén activos.");
}
