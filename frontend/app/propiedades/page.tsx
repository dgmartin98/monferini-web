"use client";

import { ArchiveAction, ArchiveBadge, useCanWrite } from "../session";

import { useEffect, useState } from "react";
import { contactRequest } from "../contacts";
import { OperationForm, Options, PropertyForm } from "./forms";
import { areaFields, integerFields, jsonRequest, money, normalize, operationTypes, propertyRequest, propertyTypes, statuses, zone } from "./model";
import type { Operation, Owner, Property } from "./model";

type View = { kind: "list" } | { kind: "detail"; property: Property } |
  { kind: "propertyForm"; property?: Property; contacts: Owner[] } |
  { kind: "operationForm"; property: Property; operation?: Operation };

export default function PropertiesPage() {
  const canWrite = useCanWrite();
  const [view, setView] = useState<View>({ kind: "list" });
  const [rows, setRows] = useState<Property[]>([]);
  const [filters, setFilters] = useState({ search: "", zone: "", propertyType: "", operationType: "", status: "" });
  const [revision, setRevision] = useState(0);
  const [loading, setLoading] = useState(true);
  const [listError, setListError] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [showArchived, setShowArchived] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    propertyRequest<Property[]>("", { signal: controller.signal })
      .then(value => { if (!controller.signal.aborted) setRows(value); })
      .catch(() => { if (!controller.signal.aborted) setListError("No se pudieron cargar los inmuebles."); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [revision]);

  function navigate(next: View) {
    setError("");
    setNotice("");
    setView(next);
  }

  function showList() {
    navigate({ kind: "list" });
    setLoading(true);
    setListError("");
    setRevision(value => value + 1);
  }

  async function run(action: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "No se pudo completar la operación.");
    } finally {
      setBusy(false);
    }
  }

  function editProperty(property?: Property) {
    void run(async () => {
      const contacts = await contactRequest<Owner[]>();
      navigate({ kind: "propertyForm", property, contacts });
    });
  }

  function openProperty(id: number) {
    void run(async () => {
      const property = await propertyRequest<Property>("/" + id);
      navigate({ kind: "detail", property });
    });
  }

  function saveProperty(data: unknown) {
    if (view.kind !== "propertyForm") return;
    const id = view.property?.propertyId;
    void run(async () => {
      const property = await propertyRequest<Property>(id ? "/" + id : "", jsonRequest(id ? "PUT" : "POST", data));
      navigate({ kind: "detail", property });
      setNotice(id ? "Cambios guardados." : "Inmueble creado.");
    });
  }

  function saveOperation(data: unknown) {
    if (view.kind !== "operationForm") return;
    const { property, operation } = view;
    const id = operation?.operationId;
    void run(async () => {
      const path = "/" + property.propertyId + "/operations";
      const saved = await propertyRequest<Operation>(id ? path + "/" + id : path, jsonRequest(id ? "PUT" : "POST", data));
      const operations = id ? property.operations.map(item => item.operationId === id ? saved : item) : [...property.operations, saved];
      navigate({ kind: "detail", property: { ...property, operations } });
      setNotice(id ? "Operación actualizada." : "Operación creada.");
    });
  }

  const matches = rows.filter(row =>
    (showArchived || !row.archivedAt) &&
    normalize(row.address + " " + (row.addressComplement ?? "")).includes(normalize(filters.search)) &&
    normalize(zone(row)).includes(normalize(filters.zone)) &&
    (!filters.propertyType || row.propertyType === filters.propertyType) &&
    ((!filters.operationType && !filters.status) || row.operations.some(operation =>
      (!filters.operationType || operation.operationType === filters.operationType) &&
      (!filters.status || operation.status === filters.status))));

  const property = view.kind === "list" ? undefined : view.property;
  const title = view.kind === "list" ? "Inmuebles" : view.kind === "detail" ? view.property.address :
    view.kind === "propertyForm" ? (property ? "Editar inmueble" : "Nuevo inmueble") :
    view.operation ? "Editar operación" : "Nueva operación";

  function cancel() {
    if (property) navigate({ kind: "detail", property });
    else showList();
  }

  return (
    <>
      {view.kind !== "list" && <button className="back" disabled={busy} onClick={view.kind === "detail" ? showList : cancel}>
        ← {view.kind === "detail" || !property ? "Inmuebles" : property.address}
      </button>}
      <div className="heading">
        <h1>{title}</h1>
        {view.kind === "list" && canWrite && <button disabled={busy} onClick={() => editProperty()}>Nuevo inmueble</button>}
        {view.kind === "detail" && canWrite && !view.property.archivedAt && <button disabled={busy} onClick={() => editProperty(view.property)}>Editar inmueble</button>}
      </div>
      {(error || (view.kind === "list" && listError)) && <p role="alert" className="error">{error || listError}</p>}
      {notice && <p role="status" className="success">{notice}</p>}

      {view.kind === "list" && <>
        <div className="panel inset property-filters">
          <label className="archive-filter"><input type="checkbox" checked={showArchived} onChange={event => setShowArchived(event.target.checked)} /> Incluir archivados</label>
          <label>Dirección<input value={filters.search} onChange={event => setFilters({ ...filters, search: event.target.value })} /></label>
          <label>Zona<input value={filters.zone} onChange={event => setFilters({ ...filters, zone: event.target.value })} placeholder="Barrio, ciudad o provincia" /></label>
          <label>Tipo<select value={filters.propertyType} onChange={event => setFilters({ ...filters, propertyType: event.target.value })}>
            <option value="">Todos</option><Options labels={propertyTypes} />
          </select></label>
          <label>Operación<select value={filters.operationType} onChange={event => setFilters({ ...filters, operationType: event.target.value })}>
            <option value="">Todas</option><Options labels={operationTypes} />
          </select></label>
          <label>Estado<select value={filters.status} onChange={event => setFilters({ ...filters, status: event.target.value })}>
            <option value="">Todos</option><Options labels={statuses} />
          </select></label>
        </div>
        <section className="panel" aria-label="Lista de inmuebles">
          {loading ? <p className="inset" role="status">Cargando inmuebles…</p> : listError ?
            <div className="inset"><button className="secondary" onClick={showList}>Volver a intentar</button></div> :
            matches.length === 0 ? <p className="inset">{rows.length ? "No hay inmuebles que coincidan con los filtros." : "Todavía no hay inmuebles."}</p> :
              <ul className="contact-list">{matches.map(row => (
                <li key={row.propertyId}>
                  <button className="contact-row" disabled={busy} onClick={() => openProperty(row.propertyId)}>
                    <span><strong>{row.address}</strong><small>{[row.addressComplement, zone(row)].filter(Boolean).join(" · ")}</small></span>
                    <span className="roles"><span>{propertyTypes[row.propertyType]}</span>{row.archivedAt && <span>Archivado</span>}</span>
                  </button>
                </li>
              ))}</ul>}
        </section>
      </>}

      {view.kind === "detail" && <>
        <dl className="panel inset detail">
          <div><dt>Tipo</dt><dd>{propertyTypes[view.property.propertyType]}</dd></div>
          {view.property.addressComplement && <div><dt>Complemento</dt><dd>{view.property.addressComplement}</dd></div>}
          {zone(view.property) && <div><dt>Zona</dt><dd>{zone(view.property)}</dd></div>}
          {Object.entries({ ...integerFields, ...areaFields }).map(([name, label]) => {
            const value = view.property[name as keyof typeof integerFields | keyof typeof areaFields];
            return value === null ? null : <div key={name}><dt>{label}</dt><dd>{value.toLocaleString("es-AR")}</dd></div>;
          })}
          <div><dt>Propietarios</dt><dd className="roles">{view.property.owners.length ?
            view.property.owners.map(owner => <span key={owner.contactId}>{owner.name}</span>) : "Sin propietarios vinculados"}</dd></div>
          {view.property.notes && <div className="wide"><dt>Notas</dt><dd className="notes">{view.property.notes}</dd></div>}
        </dl>
        <div className="property-operations"><ArchiveBadge record={view.property} />
          <ArchiveAction kind="properties" id={view.property.propertyId} record={view.property} done={showList} /></div>
        <section className="property-operations">
          <div className="heading">
            <h2>Operaciones</h2>
            {canWrite && !view.property.archivedAt && <button onClick={() => navigate({ kind: "operationForm", property: view.property })}>Nueva operación</button>}
          </div>
          <label className="archive-filter"><input type="checkbox" checked={showArchived} onChange={event => setShowArchived(event.target.checked)} /> Incluir operaciones archivadas</label>
          {view.property.operations.length === 0 && <p className="panel inset">Todavía no hay ofertas de venta o alquiler.</p>}
          {view.property.operations.filter(operation => showArchived || !operation.archivedAt).map(operation => (
            <article className="panel inset operation" key={operation.operationId}>
              <div className="heading">
                <h3>{operationTypes[operation.operationType]} · {money(operation.price, operation.currency)}</h3>
                {canWrite && !view.property.archivedAt && !operation.archivedAt &&
                  <button className="secondary" onClick={() => navigate({ kind: "operationForm", property: view.property, operation })}>Editar operación</button>}
              </div>
              <dl className="detail operation-data">
                <div><dt>Estado</dt><dd>{statuses[operation.status]}</dd></div>
                {operation.expensesAmount !== null && <div><dt>Expensas</dt><dd>{operation.expensesAmount.toLocaleString("es-AR")}</dd></div>}
                {operation.publicationUrl && <div><dt>Publicación</dt><dd><a href={operation.publicationUrl} target="_blank" rel="noreferrer">Abrir publicación</a></dd></div>}
                {operation.notes && <div className="wide"><dt>Notas</dt><dd className="notes">{operation.notes}</dd></div>}
              </dl>
              <div className="property-operations"><ArchiveBadge record={operation} />
                <ArchiveAction kind="operations" id={operation.operationId} record={operation}
                  done={() => openProperty(view.property.propertyId)} /></div>
            </article>
          ))}
        </section>
      </>}

      {view.kind === "propertyForm" && <PropertyForm row={view.property} contacts={view.contacts} busy={busy} onSave={saveProperty} onCancel={cancel} />}
      {view.kind === "operationForm" && <OperationForm row={view.operation} busy={busy} onSave={saveOperation} onCancel={cancel} />}
    </>
  );
}
