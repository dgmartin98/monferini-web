"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import { contactRequest } from "../../contacts";
import type { Contact } from "../../contacts";
import { propertyRequest } from "../../propiedades/model";
import type { CrmProperty } from "../model";
import { inquiryRequest, jsonRequest } from "../model";

type SourceRow = Record<string, string | null>;
type Preview = { headers: string[]; rows: SourceRow[] };
type ColumnMapping = { name: string; email: string; phone: string; message: string; receivedAt: string };
type Decision = { contactId: string; createContact: boolean; contactRoleCode: string; operationId: string };
const contactRoles = { Owner: "Propietario", Buyer: "Comprador", Tenant: "Inquilino", Seller: "Vendedor", Landlord: "Locador", Guarantor: "Garante", Other: "Otro" };

const aliases = {
  name: ["nombre", "name", "contacto", "nombre completo", "interesado", "lead"],
  email: ["email", "e-mail", "correo", "correo electronico", "mail"],
  phone: ["telefono", "teléfono", "phone", "celular", "whatsapp"],
  message: ["mensaje", "message", "consulta", "pregunta", "comentario", "detalle"],
  receivedAt: ["fecha", "fecha de consulta", "fecha de contacto", "received at", "date"],
};
const cleanHeader = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

export default function ImportInquiriesPage() {
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [properties, setProperties] = useState<CrmProperty[]>([]);
  const [preview, setPreview] = useState<Preview>();
  const [mapping, setMapping] = useState<ColumnMapping>({ name: "", email: "", phone: "", message: "", receivedAt: "" });
  const [decisions, setDecisions] = useState<Record<number, Decision>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([contactRequest<Contact[]>("", { signal: controller.signal }), propertyRequest<CrmProperty[]>("", { signal: controller.signal })])
      .then(([people, homes]) => { if (!controller.signal.aborted) { setContacts(people); setProperties(homes); } })
      .catch(problem => { if (!controller.signal.aborted) setError(problem instanceof Error ? problem.message : "No se pudieron cargar contactos y operaciones."); });
    return () => controller.abort();
  }, []);

  const allOperations = useMemo(() => properties.flatMap(property => property.operations.map(operation => ({ ...operation, address: property.address }))), [properties]);
  const mappedRows = useMemo(() => (preview?.rows ?? []).map(row => ({
    name: value(row, mapping.name), email: value(row, mapping.email), phone: value(row, mapping.phone), message: value(row, mapping.message), receivedAt: parseDate(value(row, mapping.receivedAt)),
  })), [preview, mapping]);
  const matches = useMemo(() => mappedRows.map(row => contacts.filter(contact => !contact.archivedAt && isMatch(row, contact))), [mappedRows, contacts]);

  async function parse(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(""); setNotice(""); setPreview(undefined); setDecisions({});
    const file = new FormData(event.currentTarget).get("file");
    if (!(file instanceof File) || !file.size) { setError("Seleccioná un archivo .xlsx."); return; }
    const body = new FormData(); body.set("file", file);
    setBusy(true);
    try {
      const result = await inquiryRequest<Preview>("/inquiry-import/preview", { method: "POST", body });
      setPreview(result);
      const next: ColumnMapping = { name: "", email: "", phone: "", message: "", receivedAt: "" };
      for (const key of Object.keys(aliases) as (keyof ColumnMapping)[]) next[key] = result.headers.find(header => aliases[key].includes(cleanHeader(header))) ?? "";
      setMapping(next);
    } catch (problem) { setError(problem instanceof Error ? problem.message : "No se pudo leer el archivo."); }
    finally { setBusy(false); }
  }

  function choose(index: number, choice: string) {
    setDecisions(previous => ({ ...previous, [index]: { contactId: choice.startsWith("contact:") ? choice.slice(8) : "", createContact: choice === "create", contactRoleCode: previous[index]?.contactRoleCode ?? "", operationId: previous[index]?.operationId ?? "" } }));
  }
  function chooseOperation(index: number, operationId: string) {
    setDecisions(previous => ({ ...previous, [index]: { contactId: previous[index]?.contactId ?? "", createContact: previous[index]?.createContact ?? false, contactRoleCode: previous[index]?.contactRoleCode ?? "", operationId } }));
  }
  function chooseRole(index: number, contactRoleCode: string) {
    setDecisions(previous => ({ ...previous, [index]: { contactId: previous[index]?.contactId ?? "", createContact: previous[index]?.createContact ?? false, contactRoleCode, operationId: previous[index]?.operationId ?? "" } }));
  }

  async function commit() {
    if (!preview || busy) return;
    const rows = mappedRows.map((row, index) => ({
      ...row, contactId: decisions[index]?.contactId ? Number(decisions[index].contactId) : null,
      receivedAt: row.receivedAt,
      createContact: decisions[index]?.createContact ?? false,
      contactRoleCode: decisions[index]?.contactRoleCode || null,
      operationId: decisions[index]?.operationId ? Number(decisions[index].operationId) : null,
      originalData: preview.rows[index],
    }));
    const unresolved = rows.findIndex((row, index) => !row.contactId && !row.createContact || row.createContact && (!row.name?.trim() || !decisions[index]?.contactRoleCode));
    if (unresolved >= 0) { setError(`Resolvé el contacto de la fila ${unresolved + 2}. Para crear un contacto, asigná una columna de nombre.`); return; }
    setBusy(true); setError(""); setNotice("");
    try {
      const result = await inquiryRequest<{ imported: number; createdContacts: number }>("/inquiry-import/commit", jsonRequest("POST", { rows }));
      setNotice(`Se importaron ${result.imported} consultas y se crearon ${result.createdContacts} contactos.`); setPreview(undefined); setDecisions({});
    } catch (problem) { setError(problem instanceof Error ? problem.message : "No se pudo guardar la importación."); }
    finally { setBusy(false); }
  }

  return <>
    <p><Link href="/consultas">← Consultas y seguimientos</Link></p>
    <div className="heading"><h1>Importar consultas de Mercado Libre</h1></div>
    <p>Se admite el primer libro y su primera hoja en formato .xlsx (hasta 10 MB y 5000 filas). Revisá los campos, las coincidencias y cada decisión antes de importar.</p>
    {error && <p className="error" role="alert">{error}</p>}{notice && <p className="success" role="status">{notice}</p>}
    <form className="panel inset actions" onSubmit={parse}><label>Archivo Excel (.xlsx)<input name="file" type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" required /></label><button disabled={busy}>{busy ? "Leyendo…" : "Cargar vista previa"}</button></form>
    {preview && <>
      <section className="panel inset property-operations"><h2>Asignar columnas</h2><div className="fields">
        <ColumnSelect label="Nombre (necesario para crear contactos)" name="name" headers={preview.headers} mapping={mapping} setMapping={setMapping} />
        <ColumnSelect label="Correo" name="email" headers={preview.headers} mapping={mapping} setMapping={setMapping} />
        <ColumnSelect label="Teléfono" name="phone" headers={preview.headers} mapping={mapping} setMapping={setMapping} />
        <ColumnSelect label="Mensaje o consulta" name="message" headers={preview.headers} mapping={mapping} setMapping={setMapping} />
        <ColumnSelect label="Fecha de consulta" name="receivedAt" headers={preview.headers} mapping={mapping} setMapping={setMapping} />
      </div><p>{preview.rows.length} filas. No se descarta ninguna automáticamente. Se guardará el canal Portal y la fila original para revisar el origen.</p></section>
      <section className="property-operations" aria-label="Vista previa de filas">
        {preview.rows.map((raw, index) => {
          const fields = mappedRows[index]; const possible = matches[index]; const decision = decisions[index];
          const selected = decision?.contactId ? `contact:${decision.contactId}` : decision?.createContact ? "create" : "";
          return <article className="panel inset operation" key={index}>
            <div className="heading"><h2>Fila {index + 2}</h2>{possible.length > 0 && <span className="roles"><span>Posible duplicado · revisar</span></span>}</div>
            <dl className="detail operation-data"><div><dt>Nombre</dt><dd>{fields.name || "—"}</dd></div><div><dt>Correo</dt><dd>{fields.email || "—"}</dd></div><div><dt>Teléfono</dt><dd>{fields.phone || "—"}</dd></div><div className="wide"><dt>Consulta</dt><dd className="notes">{fields.message || "—"}</dd></div></dl>
            <div className="fields"><label>Contacto para esta fila<select value={selected} onChange={event => choose(index, event.target.value)} required>
              <option value="">Elegí contacto o acción…</option>{possible.length > 0 && <optgroup label="Posibles coincidencias">{possible.map(contact => <option key={contact.contactId} value={`contact:${contact.contactId}`}>{contact.name} · usar existente</option>)}</optgroup>}
              <optgroup label="Contactos existentes">{contacts.filter(contact => !possible.some(row => row.contactId === contact.contactId)).map(contact => <option key={contact.contactId} value={`contact:${contact.contactId}`}>{contact.name}</option>)}</optgroup>
              <option value="create">Crear contacto nuevo {fields.name ? `(${fields.name})` : ""}</option></select></label>
              {decision?.createContact && <label>Rol del contacto nuevo<select value={decision.contactRoleCode} onChange={event => chooseRole(index, event.target.value)} required><option value="">Elegí un rol…</option>{Object.entries(contactRoles).map(([role, label]) => <option key={role} value={role}>{label}</option>)}</select></label>}
              <label>Operación (opcional)<select value={decision?.operationId ?? ""} onChange={event => chooseOperation(index, event.target.value)}><option value="">Sin vincular</option>{allOperations.map(operation => <option key={operation.operationId} value={operation.operationId}>{operation.address} · {operation.operationType}</option>)}</select></label>
            </div>
            <details><summary>Datos originales de la fila</summary><pre className="source-data">{JSON.stringify(raw, null, 2)}</pre></details>
          </article>;
        })}
      </section>
      <div className="actions property-operations"><button disabled={busy || preview.rows.length === 0} onClick={() => void commit()}>{busy ? "Importando…" : `Importar ${preview.rows.length} consultas`}</button><button className="secondary" disabled={busy} onClick={() => { setPreview(undefined); setDecisions({}); }}>Cancelar</button></div>
    </>}
  </>;
}

function ColumnSelect({ label, name, headers, mapping, setMapping, required = false }: { label: string; name: keyof ColumnMapping; headers: string[]; mapping: ColumnMapping; setMapping: (value: ColumnMapping) => void; required?: boolean }) {
  return <label>{label}<select required={required} value={mapping[name]} onChange={event => setMapping({ ...mapping, [name]: event.target.value })}><option value="">Sin asignar</option>{headers.map(header => <option key={header} value={header}>{header}</option>)}</select></label>;
}
function value(row: SourceRow, column: string) { return column ? row[column] ?? "" : ""; }
function isMatch(row: { name: string; email: string; phone: string }, contact: Contact) {
  return Boolean((row.email && contact.email?.toLowerCase() === row.email.toLowerCase()) ||
    (row.phone && contact.phone?.replace(/\D/g, "") === row.phone.replace(/\D/g, "")) ||
    (row.name && contact.name.trim().toLowerCase() === row.name.trim().toLowerCase()));
}
function parseDate(value: string): string | null {
  if (!value.trim()) return null;
  if (/^\d+(\.\d+)?$/.test(value)) {
    const excelDate = new Date(Date.UTC(1899, 11, 30) + Number(value) * 86400000);
    return Number.isNaN(excelDate.getTime()) ? null : excelDate.toISOString();
  }
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
}
