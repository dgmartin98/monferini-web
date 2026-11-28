"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { useSearchParams } from "next/navigation";
import { contactRequest } from "../contacts";
import type { Contact } from "../contacts";
import { propertyRequest } from "../propiedades/model";
import { useCanWrite } from "../session";
import { followUpStatuses, followUpTypes, inquiryChannels, inquiryStatuses, inquiryRequest, jsonRequest } from "./model";
import type { CrmProperty, FollowUp, FollowUpStatus, FollowUpType, Inquiry, InquiryChannel, InquiryStatus } from "./model";

type View = { kind: "list" } | { kind: "inquiry"; row: Inquiry } | { kind: "followUp"; row: FollowUp } | { kind: "inquiryForm"; row?: Inquiry } | { kind: "followUpForm"; row?: FollowUp; contactId?: number; inquiryId?: number };
type Tab = "inquiries" | "followUps";

export default function InquiriesPage() {
  const canWrite = useCanWrite();
  const searchParams = useSearchParams();
  const [view, setView] = useState<View>({ kind: "list" });
  const [tab, setTab] = useState<Tab>("inquiries");
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [properties, setProperties] = useState<CrmProperty[]>([]);
  const [inquiries, setInquiries] = useState<Inquiry[]>([]);
  const [followUps, setFollowUps] = useState<FollowUp[]>([]);
  const [filters, setFilters] = useState({ contactId: searchParams.get("contactId") ?? "", status: "", from: "", to: "" });
  const [revision, setRevision] = useState(0);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([contactRequest<Contact[]>("", { signal: controller.signal }), propertyRequest<CrmProperty[]>("", { signal: controller.signal })])
      .then(([contactRows, propertyRows]) => { if (!controller.signal.aborted) { setContacts(contactRows); setProperties(propertyRows); } })
      .catch(problem => { if (!controller.signal.aborted) setError(problem instanceof Error ? problem.message : "No se pudieron cargar los datos."); });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    const inquiryParams = new URLSearchParams();
    const followUpParams = new URLSearchParams();
    if (filters.contactId) { inquiryParams.set("contactId", filters.contactId); followUpParams.set("contactId", filters.contactId); }
    if (filters.status) {
      if (tab === "inquiries") inquiryParams.set("status", filters.status);
      else followUpParams.set("status", filters.status);
    }
    if (filters.from) { inquiryParams.set("from", filters.from + "T00:00:00Z"); followUpParams.set("from", filters.from + "T00:00:00Z"); }
    if (filters.to) { inquiryParams.set("to", filters.to + "T23:59:59.999Z"); followUpParams.set("to", filters.to + "T23:59:59.999Z"); }
    const inquiryQuery = inquiryParams.toString();
    const followUpQuery = followUpParams.toString();
    Promise.all([
      inquiryRequest<Inquiry[]>("/inquiries" + (inquiryQuery ? "?" + inquiryQuery : ""), { signal: controller.signal }),
      inquiryRequest<FollowUp[]>("/follow-ups" + (followUpQuery ? "?" + followUpQuery : ""), { signal: controller.signal }),
    ]).then(([inquiryRows, followUpRows]) => {
      if (!controller.signal.aborted) { setInquiries(inquiryRows); setFollowUps(followUpRows); setLoading(false); }
    }).catch(problem => {
      if (!controller.signal.aborted) { setError(problem instanceof Error ? problem.message : "No se pudieron cargar consultas y seguimientos."); setLoading(false); }
    });
    return () => controller.abort();
  }, [filters, revision, tab]);

  function refresh() { setRevision(value => value + 1); }
  function navigate(next: View) { setError(""); setNotice(""); setView(next); }
  function filtersSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setFilters({ contactId: String(data.get("contactId") ?? ""), status: String(data.get("status") ?? ""), from: String(data.get("from") ?? ""), to: String(data.get("to") ?? "") });
  }
  async function openInquiry(id: number) {
    setBusy(true);
    try { navigate({ kind: "inquiry", row: await inquiryRequest<Inquiry>("/inquiries/" + id) }); }
    catch (problem) { setError(problem instanceof Error ? problem.message : "No se pudo abrir la consulta."); }
    finally { setBusy(false); }
  }
  async function openFollowUp(id: number) {
    setBusy(true);
    try { navigate({ kind: "followUp", row: await inquiryRequest<FollowUp>("/follow-ups/" + id) }); }
    catch (problem) { setError(problem instanceof Error ? problem.message : "No se pudo abrir el seguimiento."); }
    finally { setBusy(false); }
  }
  async function saveInquiry(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (view.kind !== "inquiryForm" || busy) return;
    const data = new FormData(event.currentTarget); const id = view.row?.inquiryId;
    const payload = { contactId: Number(data.get("contactId")), operationId: data.get("operationId") ? Number(data.get("operationId")) : null,
      receivedAt: dateValue(String(data.get("receivedAt") ?? "")), channel: data.get("channel"), message: data.get("message"), status: data.get("status"), notes: data.get("notes") };
    await save(`/inquiries${id ? "/" + id : ""}`, id ? "PUT" : "POST", payload, "inquiry");
  }
  async function saveFollowUp(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (view.kind !== "followUpForm" || busy) return;
    const data = new FormData(event.currentTarget); const id = view.row?.followUpId;
    const payload = { contactId: Number(data.get("contactId")), inquiryId: data.get("inquiryId") ? Number(data.get("inquiryId")) : null,
      type: data.get("type"), description: data.get("description"), dueAt: dateValue(String(data.get("dueAt") ?? "")),
      status: data.get("status"), completedAt: dateValue(String(data.get("completedAt") ?? "")), notes: data.get("notes") };
    await save(`/follow-ups${id ? "/" + id : ""}`, id ? "PUT" : "POST", payload, "followUp");
  }
  async function save(path: string, method: string, payload: unknown, kind: "inquiry" | "followUp") {
    setBusy(true); setError("");
    try {
      if (kind === "inquiry") { const row = await inquiryRequest<Inquiry>(path, jsonRequest(method, payload)); navigate({ kind: "inquiry", row }); setNotice("Consulta guardada."); }
      else { const row = await inquiryRequest<FollowUp>(path, jsonRequest(method, payload)); navigate({ kind: "followUp", row }); setNotice("Seguimiento guardado."); }
      refresh();
    } catch (problem) { setError(problem instanceof Error ? problem.message : "No se pudo guardar."); }
    finally { setBusy(false); }
  }

  const title = view.kind === "list" ? (tab === "inquiries" ? "Consultas" : "Seguimientos") : view.kind === "inquiry" ? `Consulta · ${view.row.contactName}` :
    view.kind === "followUp" ? `Seguimiento · ${view.row.contactName}` : view.kind === "inquiryForm" ? (view.row ? "Editar consulta" : "Nueva consulta") : (view.row ? "Editar seguimiento" : "Nuevo seguimiento");
  const currentInquiries = inquiries.filter(row => !filters.status || row.status === filters.status);
  const currentFollowUps = followUps.filter(row => !filters.status || row.status === filters.status);
  return <>
    {view.kind !== "list" && <button className="back" disabled={busy} onClick={() => navigate({ kind: "list" })}>← Consultas y seguimientos</button>}
    <div className="heading"><h1>{title}</h1>
      {view.kind === "list" && canWrite && <button disabled={busy || contacts.length === 0} onClick={() => navigate(tab === "inquiries" ? { kind: "inquiryForm" } : { kind: "followUpForm" })}>Nuevo {tab === "inquiries" ? "consulta" : "seguimiento"}</button>}
      {view.kind === "inquiry" && canWrite && <button onClick={() => navigate({ kind: "inquiryForm", row: view.row })}>Editar consulta</button>}
      {view.kind === "followUp" && canWrite && <button onClick={() => navigate({ kind: "followUpForm", row: view.row })}>Editar seguimiento</button>}
    </div>
    {error && <p role="alert" className="error">{error}</p>}{notice && <p role="status" className="success">{notice}</p>}

    {view.kind === "list" && <>
      <div className="actions" role="tablist" aria-label="Tipo de registro">
        <button className={tab === "inquiries" ? "" : "secondary"} role="tab" aria-selected={tab === "inquiries"} onClick={() => { setTab("inquiries"); setFilters({ ...filters, status: "" }); }}>Consultas</button>
        <button className={tab === "followUps" ? "" : "secondary"} role="tab" aria-selected={tab === "followUps"} onClick={() => { setTab("followUps"); setFilters({ ...filters, status: "" }); }}>Seguimientos</button>
      </div>
      <form className="panel inset property-filters" onSubmit={filtersSubmit}>
        <label>Contacto<select name="contactId" defaultValue={filters.contactId}><option value="">Todos</option>{contacts.map(row => <option key={row.contactId} value={row.contactId}>{row.name}</option>)}</select></label>
        <label>Estado<select name="status" defaultValue={filters.status}><option value="">Todos</option>{Object.entries(tab === "inquiries" ? inquiryStatuses : followUpStatuses).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
        <label>Fecha desde<input name="from" type="date" defaultValue={filters.from} /></label><label>Fecha hasta<input name="to" type="date" defaultValue={filters.to} /></label>
        <div className="wide actions"><button type="submit">Aplicar filtros</button><button className="secondary" type="button" onClick={() => setFilters({ contactId: "", status: "", from: "", to: "" })}>Limpiar filtros</button></div>
      </form>
      <section className="panel property-operations" aria-label={tab === "inquiries" ? "Listado de consultas" : "Listado de seguimientos"}>
        {loading ? <p className="inset" role="status">Cargando…</p> : tab === "inquiries" ? currentInquiries.length === 0 ? <p className="inset">No hay consultas para mostrar.</p> :
          <ul className="contact-list">{currentInquiries.map(row => <li key={row.inquiryId}><button className="contact-row" onClick={() => void openInquiry(row.inquiryId)} disabled={busy}>
            <span><strong>{row.contactName} · {inquiryChannels[row.channel]}</strong><small>{formatDate(row.receivedAt)}{row.operationAddress && ` · ${row.operationAddress}`}{row.message && ` · ${row.message}`}</small></span><span>{inquiryStatuses[row.status]}</span>
          </button></li>)}</ul> : currentFollowUps.length === 0 ? <p className="inset">No hay seguimientos para mostrar.</p> :
          <ul className="contact-list">{currentFollowUps.map(row => <li key={row.followUpId}><button className="contact-row" onClick={() => void openFollowUp(row.followUpId)} disabled={busy}>
            <span><strong>{row.contactName} · {followUpTypes[row.type]}</strong><small>{row.description}{row.inquirySummary && ` · ${row.inquirySummary}`}</small></span><span>{row.dueAt ? formatDate(row.dueAt) : "Sin fecha"} · {followUpStatuses[row.status]}</span>
          </button></li>)}</ul>}
      </section>
    </>}

    {view.kind === "inquiry" && <>
      <dl className="panel inset detail"><div><dt>Contacto</dt><dd><Link href={`/?contactId=${view.row.contactId}`}>{view.row.contactName}</Link></dd></div><div><dt>Recibida</dt><dd>{formatDate(view.row.receivedAt)}</dd></div>
        <div><dt>Canal</dt><dd>{inquiryChannels[view.row.channel]}</dd></div><div><dt>Estado</dt><dd>{inquiryStatuses[view.row.status]}</dd></div>{view.row.operationAddress && <div><dt>Operación</dt><dd>{view.row.operationAddress}</dd></div>}
        {view.row.message && <div className="wide"><dt>Mensaje</dt><dd className="notes">{view.row.message}</dd></div>}{view.row.notes && <div className="wide"><dt>Notas</dt><dd className="notes">{view.row.notes}</dd></div>}
      </dl>
      {view.row.importSourceData && <details className="panel inset property-operations"><summary>Datos originales importados</summary><pre className="source-data">{view.row.importSourceData}</pre></details>}
      <section className="property-operations"><div className="heading"><h2>Historial de seguimientos</h2>{canWrite && <button onClick={() => navigate({ kind: "followUpForm", contactId: view.row.contactId, inquiryId: view.row.inquiryId })}>Nuevo seguimiento</button>}</div>
        {view.row.followUps.length ? <ul className="panel contact-list">{view.row.followUps.map(row => <li key={row.followUpId}><button className="contact-row" onClick={() => void openFollowUp(row.followUpId)}><span><strong>{followUpTypes[row.type]} · {row.description}</strong><small>{row.dueAt ? formatDate(row.dueAt) : "Sin fecha prevista"}</small></span><span>{followUpStatuses[row.status]}</span></button></li>)}</ul> : <p className="panel inset">Todavía no hay seguimientos.</p>}
      </section>
    </>}
    {view.kind === "followUp" && <dl className="panel inset detail"><div><dt>Contacto</dt><dd><Link href={`/?contactId=${view.row.contactId}`}>{view.row.contactName}</Link></dd></div><div><dt>Tipo</dt><dd>{followUpTypes[view.row.type]}</dd></div>
      <div><dt>Estado</dt><dd>{followUpStatuses[view.row.status]}</dd></div>{view.row.dueAt && <div><dt>Fecha prevista</dt><dd>{formatDate(view.row.dueAt)}</dd></div>}{view.row.completedAt && <div><dt>Fecha realizada</dt><dd>{formatDate(view.row.completedAt)}</dd></div>}
      {view.row.inquiryId && <div><dt>Consulta vinculada</dt><dd><button className="secondary" onClick={() => void openInquiry(view.row.inquiryId!)}>{view.row.inquirySummary}</button></dd></div>}<div className="wide"><dt>Descripción</dt><dd className="notes">{view.row.description}</dd></div>{view.row.notes && <div className="wide"><dt>Notas</dt><dd className="notes">{view.row.notes}</dd></div>}
    </dl>}

    {view.kind === "inquiryForm" && <form className="panel inset" onSubmit={saveInquiry}><fieldset className="fields" disabled={busy}>
      <label>Contacto<select name="contactId" required defaultValue={view.row?.contactId ?? searchParams.get("contactId") ?? ""}><option value="">Seleccioná…</option>{contacts.map(row => <option key={row.contactId} value={row.contactId}>{row.name}</option>)}</select></label>
      <label>Operación<select name="operationId" defaultValue={view.row?.operationId ?? ""}><option value="">Sin vincular</option>{properties.flatMap(property => property.operations.map(operation => <option key={operation.operationId} value={operation.operationId}>{property.address} · {operation.operationType}</option>))}</select></label>
      <label>Fecha de recepción<input name="receivedAt" type="datetime-local" required defaultValue={datetimeInput(view.row?.receivedAt)} /></label>
      <label>Canal<select name="channel" required defaultValue={view.row?.channel ?? "Phone"}>{Object.entries(inquiryChannels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
      <label>Estado<select name="status" required defaultValue={view.row?.status ?? "Open"}>{Object.entries(inquiryStatuses).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
      <label className="wide">Mensaje<textarea name="message" rows={4} maxLength={4000} defaultValue={view.row?.message ?? ""} /></label><label className="wide">Notas<textarea name="notes" rows={3} maxLength={2000} defaultValue={view.row?.notes ?? ""} /></label>
      <div className="wide actions"><button>{busy ? "Guardando…" : "Guardar consulta"}</button><button className="secondary" type="button" onClick={() => navigate(view.row ? { kind: "inquiry", row: view.row } : { kind: "list" })}>Cancelar</button></div>
    </fieldset></form>}
    {view.kind === "followUpForm" && <form className="panel inset" onSubmit={saveFollowUp}><fieldset className="fields" disabled={busy}>
      <label>Contacto<select name="contactId" required defaultValue={view.row?.contactId ?? view.contactId ?? searchParams.get("contactId") ?? ""} onChange={event => { const form = event.currentTarget.form; const inquiry = form?.elements.namedItem("inquiryId") as HTMLSelectElement | null; if (inquiry) inquiry.value = ""; }}><option value="">Seleccioná…</option>{contacts.map(row => <option key={row.contactId} value={row.contactId}>{row.name}</option>)}</select></label>
      <label>Consulta vinculada<select name="inquiryId" defaultValue={view.row?.inquiryId ?? view.inquiryId ?? ""}><option value="">Sin vincular</option>{inquiries.filter(row => row.contactId === (view.row?.contactId ?? view.contactId ?? Number(searchParams.get("contactId")))).map(row => <option key={row.inquiryId} value={row.inquiryId}>#{row.inquiryId} · {formatDate(row.receivedAt)} · {row.contactName}</option>)}</select></label>
      <label>Tipo<select name="type" required defaultValue={view.row?.type ?? "Call"}>{Object.entries(followUpTypes).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
      <label>Estado<select name="status" required defaultValue={view.row?.status ?? "Pending"}>{Object.entries(followUpStatuses).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
      <label>Fecha prevista<input name="dueAt" type="datetime-local" defaultValue={datetimeInput(view.row?.dueAt)} /></label><label>Fecha realizada<input name="completedAt" type="datetime-local" defaultValue={datetimeInput(view.row?.completedAt)} /></label>
      <label className="wide">Descripción<input name="description" required maxLength={500} defaultValue={view.row?.description} /></label><label className="wide">Notas<textarea name="notes" rows={3} maxLength={2000} defaultValue={view.row?.notes ?? ""} /></label>
      <div className="wide actions"><button>{busy ? "Guardando…" : "Guardar seguimiento"}</button><button className="secondary" type="button" onClick={() => navigate(view.row ? { kind: "followUp", row: view.row } : { kind: "list" })}>Cancelar</button></div>
    </fieldset></form>}
  </>;
}

function dateValue(value: string) { return value ? new Date(value).toISOString() : null; }
function datetimeInput(value?: string | null) { return value ? new Date(value).toISOString().slice(0, 16) : ""; }
function formatDate(value: string) { return new Intl.DateTimeFormat("es-AR", { dateStyle: "short", timeStyle: "short" }).format(new Date(value)); }
