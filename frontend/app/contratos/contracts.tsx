"use client";

import { ArchiveAction, ArchiveBadge, useCanWrite } from "../session";

import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { contactRequest } from "../contacts";
import { ContractObligations } from "./obligations";
import { Options } from "../propiedades/forms";
import { currencies, jsonRequest, money, propertyRequest } from "../propiedades/model";
import type { Owner, Property } from "../propiedades/model";
import { address, formatDate, RentalFilters } from "./filters";

const roles = { Landlord: "Locadores", Tenant: "Locatarios", Guarantor: "Garantes" };
const statuses = { Draft: "Borrador", Active: "Activo", Ended: "Finalizado", Cancelled: "Cancelado" };
type Role = keyof typeof roles;
type Party = Owner & { role: Role };
type PropertyChoice = Pick<Property, "propertyId" | "address" | "addressComplement" | "archivedAt">;
export type Contract = PropertyChoice & {
  rentalContractId: number;
  startDate: string;
  endDate: string;
  monthlyRent: number;
  currentMonthlyRent: number | null;
  hasRentAdjustments: boolean;
  archiveReason?: string | null;
  currency: keyof typeof currencies;
  status: keyof typeof statuses;
  notes: string | null;
  parties: Party[];
};
type View = { kind: "list" } | { kind: "detail"; row: Contract } |
  { kind: "form"; row?: Contract; properties: PropertyChoice[]; contacts: Owner[] };

export async function contractRequest<T>(path = "", init?: RequestInit): Promise<T> {
  const response = await fetch("/api/rental-contracts" + path, { cache: "no-store", ...init });
  if (response.ok) return response.json();
  if (response.status === 404) throw new Error("El contrato ya no está disponible.");
  const problem = await response.json().catch(() => null);
  if (problem?.errors) throw new Error(Object.values(problem.errors).flat().join(" "));
  throw new Error(problem?.detail ?? "No se pudo completar la operación. Revisá que la API y SQL Server estén activos.");
}

function ContractForm({ view, busy, save, cancel }: {
  view: Extract<View, { kind: "form" }>;
  busy: boolean;
  save: (data: unknown) => void;
  cancel: () => void;
}) {
  const { row, properties, contacts } = view;
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    save({
      propertyId: Number(fields.get("propertyId")),
      startDate: fields.get("startDate"),
      endDate: fields.get("endDate"),
      monthlyRent: Number(fields.get("monthlyRent")),
      currency: row?.hasRentAdjustments ? row.currency : fields.get("currency"),
      status: fields.get("status"),
      notes: fields.get("notes"),
      parties: Object.keys(roles).flatMap(role =>
        fields.getAll(role).map(contactId => ({ role, contactId: Number(contactId) }))),
    });
  }

  return (
    <form className="panel inset" onSubmit={submit}>
      <fieldset className="fields" disabled={busy}>
        <label className="wide">Inmueble
          <select name="propertyId" required defaultValue={row?.propertyId ?? ""}>
            <option value="" disabled>Seleccioná un inmueble</option>
            {properties.map(property =>
              <option key={property.propertyId} value={property.propertyId}>{address(property)}</option>)}
          </select>
        </label>
        {properties.length === 0 && <p className="wide">Creá un inmueble para poder vincularlo.</p>}
        <label>Fecha de inicio<input type="date" name="startDate" required defaultValue={row?.startDate} /></label>
        <label>Fecha de fin<input type="date" name="endDate" required defaultValue={row?.endDate} /></label>
        <label>Monto mensual inicial
          <input type="number" min="0.01" step="0.01" name="monthlyRent" required defaultValue={row?.monthlyRent}
            readOnly={row?.hasRentAdjustments} />
        </label>
        <label>Moneda
          <select name="currency" required defaultValue={row?.currency ?? ""} disabled={row?.hasRentAdjustments}>
            <option value="" disabled>Seleccioná la moneda</option>
            <Options labels={currencies} />
          </select>
        </label>
        {row?.hasRentAdjustments && <p className="wide">El importe inicial y la moneda se conservan porque el contrato tiene aumentos registrados.</p>}
        <label>Estado<select name="status" defaultValue={row?.status ?? "Draft"}><Options labels={statuses} /></select></label>
        {contacts.length === 0 && <p className="wide">Creá contactos para poder vincular a las partes.</p>}
        {(Object.keys(roles) as Role[]).map(role => (
          <fieldset className="wide" key={role}>
            <legend>{roles[role]}</legend>
            <div className="role-options owner-options">
              {contacts.map(contact => (
                <label key={contact.contactId}>
                  <input type="checkbox" name={role} value={contact.contactId}
                    defaultChecked={row?.parties.some(party => party.role === role && party.contactId === contact.contactId)} />
                  {contact.name}
                </label>
              ))}
            </div>
          </fieldset>
        ))}
        <label className="wide">Notas<textarea name="notes" rows={4} defaultValue={row?.notes ?? ""} /></label>
        <div className="wide actions">
          <button type="submit" disabled={properties.length === 0}>{busy ? "Guardando…" : "Guardar contrato"}</button>
          <button className="secondary" type="button" onClick={cancel}>Cancelar</button>
        </div>
      </fieldset>
    </form>
  );
}

export default function Contracts({ initialId }: { initialId?: number }) {
  const canWrite = useCanWrite();
  const router = useRouter();
  const [view, setView] = useState<View>({ kind: "list" });
  const [rows, setRows] = useState<Contract[]>([]);
  const [loading, setLoading] = useState(true);
  const [revision, setRevision] = useState(0);
  const [busy, setBusy] = useState(false);
  const [listError, setListError] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [propertyId, setPropertyId] = useState("");
  const [contactId, setContactId] = useState("");
  const [status, setStatus] = useState("");
  const [showArchived, setShowArchived] = useState(false);

  const properties = Array.from(new Map(rows.map(row => [row.propertyId, row])).values())
    .sort((left, right) => address(left).localeCompare(address(right), "es-AR"));
  const contacts = Array.from(new Map(rows.flatMap(row => row.parties.map(party =>
    [party.contactId, party] as const))).values())
    .sort((left, right) => left.name.localeCompare(right.name, "es-AR"));
  const matches = rows.filter(row =>
    (showArchived || !row.archivedAt) &&
    (!propertyId || row.propertyId === Number(propertyId)) &&
    (!contactId || row.parties.some(party => party.contactId === Number(contactId))) &&
    (!status || row.status === status));

  useEffect(() => {
    const controller = new AbortController();
    if (initialId !== undefined) {
      contractRequest<Contract>("/" + initialId, { signal: controller.signal })
        .then(row => { if (!controller.signal.aborted) setView({ kind: "detail", row }); })
        .catch(problem => { if (!controller.signal.aborted) setError(problem.message); })
        .finally(() => { if (!controller.signal.aborted) setLoading(false); });
      return () => controller.abort();
    }
    contractRequest<Contract[]>("", { signal: controller.signal })
      .then(value => { if (!controller.signal.aborted) setRows(value); })
      .catch(() => { if (!controller.signal.aborted) setListError("No se pudieron cargar los contratos."); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [initialId, revision]);

  function navigate(next: View) {
    setError("");
    setNotice("");
    setView(next);
  }

  function showList() {
    if (initialId !== undefined) {
      router.push("/contratos");
      return;
    }
    navigate({ kind: "list" });
    setListError("");
    setLoading(true);
    setRevision(value => value + 1);
  }

  async function run(action: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError("");
    try { await action(); }
    catch (problem) {
      setError(problem instanceof Error ? problem.message : "No se pudo completar la operación.");
    } finally { setBusy(false); }
  }

  function edit(row?: Contract) {
    void run(async () => {
      const [properties, contacts] = await Promise.all([
        propertyRequest<PropertyChoice[]>(), contactRequest<Owner[]>(),
      ]);
      navigate({ kind: "form", row, properties, contacts });
    });
  }

  function open(id: number) {
    void run(async () => navigate({ kind: "detail", row: await contractRequest<Contract>("/" + id) }));
  }

  function save(data: unknown) {
    if (view.kind !== "form") return;
    const id = view.row?.rentalContractId;
    void run(async () => {
      const row = await contractRequest<Contract>(id ? "/" + id : "", jsonRequest(id ? "PUT" : "POST", data));
      navigate({ kind: "detail", row });
      setNotice(id ? "Cambios guardados." : "Contrato creado.");
    });
  }

  function cancel() {
    if (view.kind === "form" && view.row) navigate({ kind: "detail", row: view.row });
    else showList();
  }

  if (initialId !== undefined && view.kind === "list") return (
    <>
      <button className="back" onClick={showList}>← Contratos</button>
      {loading ? <p role="status">Cargando contrato…</p> : <p role="alert" className="error">{error}</p>}
    </>
  );

  return (
    <>
      {view.kind !== "list" && <button className="back" disabled={busy} onClick={cancel}>
        ← {view.kind === "form" && view.row ? "Ficha del contrato" : "Contratos"}
      </button>}
      <div className="heading">
        <h1>{view.kind === "list" ? "Contratos de alquiler" : view.kind === "detail" ? address(view.row) :
          view.row ? "Editar contrato" : "Nuevo contrato"}</h1>
        {view.kind === "list" && canWrite && <button disabled={busy} onClick={() => edit()}>Nuevo contrato</button>}
        {view.kind === "detail" && canWrite && !view.row.archivedAt && <button disabled={busy} onClick={() => edit(view.row)}>Editar contrato</button>}
      </div>
      {(error || (view.kind === "list" && listError)) && <p role="alert" className="error">{error || listError}</p>}
      {notice && <p role="status" className="success">{notice}</p>}

      {view.kind === "list" && !loading && !listError && rows.length > 0 && (
        <div className="property-filters" role="group" aria-label="Filtros de contratos">
          <label className="archive-filter"><input type="checkbox" checked={showArchived} onChange={event => setShowArchived(event.target.checked)} /> Incluir archivados</label>
          <RentalFilters properties={properties} contacts={contacts}
            propertyId={propertyId} contactId={contactId}
            onPropertyChange={setPropertyId} onContactChange={setContactId} />
          <label>Estado
            <select value={status} onChange={event => setStatus(event.target.value)}>
              <option value="">Todos los estados</option><Options labels={statuses} />
            </select>
          </label>
        </div>
      )}
      {view.kind === "list" && (
        <section className="panel" aria-label="Lista de contratos">
          {loading ? <p className="inset" role="status">Cargando contratos…</p> :
            listError ? <div className="inset"><button className="secondary" onClick={showList}>Volver a intentar</button></div> :
            matches.length === 0 ? <p className="inset">{rows.length ?
              "No hay contratos que coincidan con los filtros." : "Todavía no hay contratos."}</p> :
              <ul className="contact-list">{matches.map(row => (
                <li key={row.rentalContractId}>
                  <button className="contact-row" disabled={busy} onClick={() => open(row.rentalContractId)}>
                    <span><strong>{address(row)}</strong><small>{formatDate(row.startDate)} al {formatDate(row.endDate)}</small></span>
                    <span className="roles"><span>{statuses[row.status]}</span>{row.archivedAt && <span>Archivado</span>}</span>
                  </button>
                </li>
              ))}</ul>}
        </section>
      )}

      {view.kind === "detail" && (<>
        <dl className="panel inset detail">
          <div><dt>Inicio</dt><dd>{formatDate(view.row.startDate)}</dd></div>
          <div><dt>Fin</dt><dd>{formatDate(view.row.endDate)}</dd></div>
          <div><dt>Monto mensual inicial</dt><dd>{money(view.row.monthlyRent, view.row.currency)}</dd></div>
          <div><dt>Alquiler mensual vigente</dt><dd>{money(view.row.currentMonthlyRent ?? view.row.monthlyRent, view.row.currency)}</dd></div>
          <div><dt>Estado</dt><dd>{statuses[view.row.status]}</dd></div>
          {(Object.keys(roles) as Role[]).map(role => {
            const parties = view.row.parties.filter(party => party.role === role);
            return <div key={role}><dt>{roles[role]}</dt><dd className="roles">{parties.length ?
              parties.map(party => <span key={party.contactId}>{party.name}</span>) : "Sin contactos vinculados"}</dd></div>;
          })}
          {view.row.notes && <div className="wide"><dt>Notas</dt><dd className="notes">{view.row.notes}</dd></div>}
        </dl>
        <div className="property-operations"><ArchiveBadge record={view.row} />
          <ArchiveAction kind="contracts" id={view.row.rentalContractId} record={view.row}
            done={() => open(view.row.rentalContractId)} /></div>
        <p><Link href={"/aumentos?contrato=" + view.row.rentalContractId}>Ver aumentos de este contrato</Link></p>
        <ContractObligations key={view.row.rentalContractId} contractId={view.row.rentalContractId} readOnly={Boolean(view.row.archivedAt)} />
      </>)}

      {view.kind === "form" && <ContractForm view={view} busy={busy} save={save} cancel={cancel} />}
    </>
  );
}
