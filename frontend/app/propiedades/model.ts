export const propertyTypes = {
  Apartment: "Departamento", PH: "PH", House: "Casa", Land: "Terreno",
  Commercial: "Local comercial", Garage: "Cochera", Other: "Otro",
};
export const operationTypes = { Sale: "Venta", Rent: "Alquiler" };
export const statuses = {
  Draft: "Borrador", Active: "Activa", Reserved: "Reservada", Paused: "Pausada", Closed: "Cerrada",
};
export const currencies = { ARS: "ARS", USD: "USD" };

export const textFields = {
  address: "Dirección", addressComplement: "Piso, unidad o complemento",
  neighborhood: "Barrio", city: "Ciudad", province: "Provincia",
};

export const integerFields = { rooms: "Ambientes", bedrooms: "Dormitorios", bathrooms: "Baños" };
export const areaFields = {
  coveredAreaM2: "Superficie cubierta (m²)", semiCoveredAreaM2: "Superficie semicubierta (m²)",
  uncoveredAreaM2: "Superficie descubierta (m²)",
};

type Keys<T> = keyof T;
export type Owner = { contactId: number; name: string; archivedAt?: string | null };

export type Operation = {
  archivedAt?: string | null;
  archiveReason?: string | null;
  operationId: number;
  propertyId: number;
  operationType: Keys<typeof operationTypes>;
  price: number;
  currency: Keys<typeof currencies>;
  expensesAmount: number | null;
  status: Keys<typeof statuses>;
  publicationUrl: string | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
};

export type Property = Record<Keys<typeof textFields>, string | null> &
  Record<Keys<typeof integerFields> | Keys<typeof areaFields>, number | null> & {
    archivedAt?: string | null;
    archiveReason?: string | null;
    propertyId: number;
    propertyType: Keys<typeof propertyTypes>;
    address: string;
    notes: string | null;
    owners: Owner[];
    operations: Operation[];
  };

export function zone(row: Property) {
  return [row.neighborhood, row.city, row.province].filter(Boolean).join(", ");
}

export function normalize(value: string) {
  return value.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().trim();
}

export function money(value: number, currency: Operation["currency"]) {
  return new Intl.NumberFormat("es-AR", { style: "currency", currency, currencyDisplay: "code" }).format(value);
}

export async function propertyRequest<T>(path = "", init?: RequestInit): Promise<T> {
  const response = await fetch("/api/properties" + path, { cache: "no-store", ...init });
  if (response.ok) return response.json();
  if (response.status === 404) throw new Error("El inmueble o la operación ya no está disponible.");
  const problem = await response.json().catch(() => null);
  if (problem?.errors) throw new Error(Object.values(problem.errors).flat().join(" "));
  throw new Error("No se pudo completar la operación. Revisá que la API y SQL Server estén activos.");
}

export function jsonRequest(method: "POST" | "PUT", value: unknown): RequestInit {
  return { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(value) };
}
