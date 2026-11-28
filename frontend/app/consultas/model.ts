export const inquiryChannels = { Phone: "Teléfono", WhatsApp: "WhatsApp", Email: "Correo", Web: "Web", Portal: "Portal", Other: "Otro" } as const;
export const inquiryStatuses = { Open: "Abierta", Answered: "Respondida", Closed: "Cerrada" } as const;
export const followUpTypes = { Call: "Llamada", WhatsApp: "WhatsApp", Email: "Correo", Visit: "Visita", Other: "Otro" } as const;
export const followUpStatuses = { Pending: "Pendiente", Completed: "Completado", Cancelled: "Cancelado" } as const;
export type InquiryChannel = keyof typeof inquiryChannels;
export type InquiryStatus = keyof typeof inquiryStatuses;
export type FollowUpType = keyof typeof followUpTypes;
export type FollowUpStatus = keyof typeof followUpStatuses;
export type Inquiry = { inquiryId: number; contactId: number; contactName: string; operationId: number | null; operationAddress: string | null; receivedAt: string; channel: InquiryChannel; message: string | null; status: InquiryStatus; notes: string | null; importSourceData: string | null; followUps: FollowUp[] };
export type FollowUp = { followUpId: number; contactId: number; contactName: string; inquiryId: number | null; inquirySummary: string | null; type: FollowUpType; description: string; dueAt: string | null; status: FollowUpStatus; completedAt: string | null; notes: string | null };
export type CrmProperty = { propertyId: number; address: string; operations: { operationId: number; operationType: string }[] };

export async function inquiryRequest<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try { response = await fetch("/api" + path, { cache: "no-store", ...init }); }
  catch { throw new Error("No se pudo conectar con la API de consultas."); }
  if (response.ok) return response.json();
  const problem = await response.json().catch(() => null);
  if (problem?.errors) throw new Error(Object.values(problem.errors).flat().join(" "));
  throw new Error(problem?.detail ?? "No se pudo completar la operación. Revisá que la API y SQL Server estén activos.");
}

export function jsonRequest(method: string, data: unknown): RequestInit {
  return { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) };
}
