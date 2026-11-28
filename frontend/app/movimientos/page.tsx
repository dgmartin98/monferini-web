"use client";

import { ArchiveAction, ArchiveBadge, useCanWrite } from "../session";

import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { contactRequest, roleLabels } from "../contacts";
import type { Contact } from "../contacts";
import { formatDate } from "../contratos/filters";
import { Options } from "../propiedades/forms";
import { jsonRequest, money } from "../propiedades/model";
import { movementRequest, movementTypes } from "./model";
import type { Movement, MovementList } from "./model";
import { ContactOptions, MovementForm } from "./movement-form";

type View = { kind: "list" } | { kind: "detail"; row: Movement } | { kind: "form"; row?: Movement };

export default function MovementsPage() {
  const canWrite = useCanWrite();
  const [view, setView] = useState<View>({ kind: "list" });
  const [contacts, setContacts] = useState<Contact[]>();
  const [contactsError, setContactsError] = useState("");
  const [contactRevision, setContactRevision] = useState(0);
  const [query, setQuery] = useState({ params: "" });
  const [result, setResult] = useState<{ query: typeof query; data?: MovementList; error?: string }>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [showArchived, setShowArchived] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    contactRequest<Contact[]>("", { signal: controller.signal })
      .then(rows => { if (!controller.signal.aborted) setContacts(rows); })
      .catch(() => {
        if (!controller.signal.aborted) setContactsError("No se pudieron cargar los contactos.");
      });
    return () => controller.abort();
  }, [contactRevision]);

  useEffect(() => {
    const controller = new AbortController();
    movementRequest<MovementList>("?" + query.params, { signal: controller.signal })
      .then(data => { if (!controller.signal.aborted) setResult({ query, data }); })
      .catch(problem => {
        if (!controller.signal.aborted) setResult({ query, error: problem.message });
      });
    return () => controller.abort();
  }, [query]);

  function filter(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const params = new URLSearchParams();
    for (const [name, value] of new FormData(event.currentTarget)) {
      if (typeof value === "string" && value.trim()) params.set(name, value.trim());
    }
    setQuery({ params: params.toString() });
  }

  function navigate(next: View) {
    setError("");
    setNotice("");
    setView(next);
  }

  async function open(id: number) {
    setBusy(true);
    setError("");
    try {
      navigate({ kind: "detail", row: await movementRequest<Movement>("/" + id) });
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "No se pudo abrir el movimiento.");
    } finally {
      setBusy(false);
    }
  }

  async function save(data: unknown) {
    if (busy || view.kind !== "form") return;
    const id = view.row?.financialMovementId;
    setBusy(true);
    setError("");
    try {
      const row = await movementRequest<Movement>(id ? "/" + id : "", jsonRequest(id ? "PUT" : "POST", data));
      navigate({ kind: "detail", row });
      setNotice(id ? "Cambios guardados." : "Movimiento registrado.");
      setQuery(previous => ({ ...previous }));
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "No se pudo guardar el movimiento.");
    } finally {
      setBusy(false);
    }
  }

  const current = result?.query === query ? result : undefined;

  return <>
    {view.kind !== "list" && <button className="back" disabled={busy}
      onClick={() => navigate({ kind: "list" })}>← Movimientos</button>}
    <div className="heading">
      <h1>{view.kind === "list" ? "Movimientos" : view.kind === "detail" ? view.row.concept :
        view.row ? "Editar movimiento" : "Nuevo movimiento"}</h1>
      {view.kind === "list" && canWrite && <button disabled={busy || !contacts}
        onClick={() => navigate({ kind: "form" })}>Nuevo movimiento</button>}
      {view.kind === "detail" && canWrite && !view.row.archivedAt && <button disabled={!contacts}
        onClick={() => navigate({ kind: "form", row: view.row })}>Editar movimiento</button>}
    </div>
    {error && <p role="alert" className="error">{error}</p>}
    {notice && <p role="status" className="success">{notice}</p>}
    {contactsError && <div className="panel inset">
      <p role="alert">{contactsError}</p>
      <button className="secondary" onClick={() => { setContactsError(""); setContactRevision(value => value + 1); }}>
        Volver a cargar contactos
      </button>
    </div>}

    <div hidden={view.kind !== "list"}>
      <form className="panel inset" onSubmit={filter} onReset={() => setQuery({ params: "" })}>
        <fieldset className="fields">
          <legend>Filtros de movimientos</legend>
          <label className="archive-filter"><input type="checkbox" checked={showArchived} onChange={event => setShowArchived(event.target.checked)} /> Incluir archivados</label>
          <label>Período<input name="period" placeholder="AAAA-MM" maxLength={7} pattern="[0-9]{4}-(0[1-9]|1[0-2])" /></label>
          <label>Tipo
            <select name="movementType"><option value="">Todos los tipos</option><Options labels={movementTypes} /></select>
          </label>
          <label>Fecha desde<input name="from" type="date" /></label>
          <label>Fecha hasta<input name="to" type="date" /></label>
          <label>Categoría<input name="category" /></label>
          <label>Contacto
            <select name="contactId" disabled={!contacts}>
              <option value="">Todos los contactos</option><ContactOptions contacts={contacts ?? []} />
            </select>
          </label>
          <label>Rol del contacto
            <select name="contactRoleCode"><option value="">Todos los roles</option><Options labels={roleLabels} /></select>
          </label>
          <div className="wide actions">
            <button type="submit">Aplicar filtros</button>
            <button type="reset" className="secondary">Limpiar filtros</button>
          </div>
        </fieldset>
      </form>

      <section className="property-operations" aria-label="Resultados de movimientos">
        {!current ? <p role="status">Cargando movimientos…</p> :
          current.error ? <p role="alert" className="error">{current.error}</p> :
          current.data && <>
            <div className="heading"><h2>Totales por moneda</h2></div>
            <div className="fields">
              {current.data.totals.map(total => <article key={total.currency} className="panel inset">
                <h3>{total.currency}</h3>
                <dl className="detail operation-data">
                  <div><dt>Ingresos</dt><dd>{money(total.income, total.currency)}</dd></div>
                  <div><dt>Egresos</dt><dd>{money(total.expense, total.currency)}</dd></div>
                  <div className="wide"><dt>Diferencia</dt><dd>{money(total.difference, total.currency)}</dd></div>
                </dl>
              </article>)}
            </div>
            <section className="panel property-operations" aria-label="Listado de movimientos">
              {current.data.rows.length === 0 ? <p className="inset">No se encontraron movimientos.</p> :
                <ul className="contact-list">{current.data.rows.filter(row => showArchived || !row.archivedAt).map(row => (
                  <li key={row.financialMovementId}>
                    <button className="contact-row" disabled={busy} onClick={() => void open(row.financialMovementId)}>
                      <span><strong>{row.concept}</strong><small>{formatDate(row.movementDate)}
                        {row.category && " · " + row.category}{row.contactName && " · " + row.contactName}</small></span>
                      <span>{movementTypes[row.movementType]} · {money(row.amount, row.currency)}{row.archivedAt && " · Anulado"}</span>
                    </button>
                  </li>
                ))}</ul>}
            </section>
          </>}
      </section>
    </div>

    {view.kind === "detail" && <>
      <MovementDetail row={view.row} />
      <div className="property-operations"><ArchiveBadge record={view.row} label="Anulado" />
        <ArchiveAction kind="movements" id={view.row.financialMovementId} record={view.row} annul done={() => {
          void open(view.row.financialMovementId);
          setQuery(previous => ({ ...previous }));
        }} /></div>
    </>}
    {view.kind === "form" && contacts && <MovementForm row={view.row} contacts={contacts} busy={busy}
      save={save} cancel={() => navigate(view.row ? { kind: "detail", row: view.row } : { kind: "list" })} />}
  </>;
}

function MovementDetail({ row }: { row: Movement }) {
  return <dl className="panel inset detail">
    <div><dt>Tipo</dt><dd>{movementTypes[row.movementType]}</dd></div>
    <div><dt>Fecha</dt><dd>{formatDate(row.movementDate)}</dd></div>
    <div><dt>Importe</dt><dd>{money(row.amount, row.currency)}</dd></div>
    {row.category && <div><dt>Categoría</dt><dd>{row.category}</dd></div>}
    {row.contactName && <div><dt>Contacto</dt><dd>{row.contactName}</dd></div>}
    {row.contactRoleCode && <div><dt>Rol del contacto</dt><dd>{roleLabels[row.contactRoleCode]}</dd></div>}
    {row.paymentMethod && <div><dt>Medio de pago</dt><dd>{row.paymentMethod}</dd></div>}
    {row.receiptReference && <div><dt>Referencia del comprobante</dt><dd>{row.receiptReference}</dd></div>}
    {row.notes && <div className="wide"><dt>Notas</dt><dd className="notes">{row.notes}</dd></div>}
  </dl>;
}
