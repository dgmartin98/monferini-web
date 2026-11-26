import type { ArchiveFields } from "./session";

export const roleLabels = {
  Owner: "Propietario",
  Buyer: "Comprador",
  Tenant: "Inquilino",
  Seller: "Vendedor",
  Landlord: "Locador",
  Guarantor: "Garante",
  Other: "Otro",
};

export type Role = keyof typeof roleLabels;

export type ContactInput = {
  name: string;
  phone: string | null;
  email: string | null;
  notes: string | null;
  roles: Role[];
};

export type Contact = ContactInput & ArchiveFields & {
  contactId: number;
  createdAt: string;
  updatedAt: string;
};

export async function contactRequest<T>(path = "", init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch("/api/contacts" + path, { cache: "no-store", ...init });
  } catch {
    throw new Error("No se pudo conectar con la API de contactos.");
  }

  if (response.ok) return response.json();
  if (response.status === 404) throw new Error("El contacto no está disponible.");

  const problem = await response.json().catch(() => null);
  if (problem?.errors) throw new Error(Object.values(problem.errors).flat().join(" "));
  throw new Error(problem?.detail ?? "No se pudo completar la operación. Revisá que la API y SQL Server estén activos.");
}
