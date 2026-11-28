"use client";

import Link from "next/link";
import { ArchiveAction, ArchiveBadge, useCanWrite } from "./session";

import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { contactRequest, roleLabels } from "./contacts";
import type { Contact, ContactInput, Role } from "./contacts";

type View =
  | { kind: "list" }
  | { kind: "detail"; contact: Contact }
  | { kind: "form"; contact?: Contact };

export default function ContactsPage() {
  const canWrite = useCanWrite();
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [view, setView] = useState<View>({ kind: "list" });
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [listError, setListError] = useState("");
  const [message, setMessage] = useState("");
  const [revision, setRevision] = useState(0);
  const [showArchived, setShowArchived] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    contactRequest<Contact[]>("", { signal: controller.signal })
      .then(rows => { if (!controller.signal.aborted) setContacts(rows); })
      .catch((problem: Error) => { if (!controller.signal.aborted) setListError(problem.message); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [revision]);

  function navigate(next: View) {
    setMessage("");
    setError("");
    setView(next);
  }

  function showList() {
    navigate({ kind: "list" });
    setListError("");
    setLoading(true);
    setRevision(value => value + 1);
  }

  async function openContact(id: number) {
    setBusy(true);
    setError("");
    try {
      const contact = await contactRequest<Contact>("/" + id);
      navigate({ kind: "detail", contact });
    } catch (problem) {
      setError((problem as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (view.kind !== "form" || busy) return;
    const fields = new FormData(event.currentTarget);
    const input: ContactInput = {
      name: String(fields.get("name") ?? ""),
      phone: String(fields.get("phone") ?? ""),
      email: String(fields.get("email") ?? ""),
      notes: String(fields.get("notes") ?? ""),
      roles: fields.getAll("roles") as Role[],
    };

    setError("");
    setBusy(true);
    try {
      const id = view.contact?.contactId;
      const saved = await contactRequest<Contact>(id ? "/" + id : "", {
        method: id ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
      });
      navigate({ kind: "detail", contact: saved });
      setMessage(id ? "Cambios guardados." : "Contacto creado.");
    } catch (problem) {
      setError((problem as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const contact = view.kind === "list" ? undefined : view.contact;
  const visibleContacts = contacts.filter(row => showArchived || !row.archivedAt);
  return (
    <>
      {view.kind !== "list" && <button className="back" onClick={showList} disabled={busy}>← Contactos</button>}
      <div className="heading">
        <h1>{view.kind === "list" ? "Contactos" : view.kind === "detail" ? view.contact.name : contact ? "Editar contacto" : "Nuevo contacto"}</h1>
        {view.kind === "list" && canWrite && <button disabled={loading || busy} onClick={() => navigate({ kind: "form" })}>Nuevo contacto</button>}
        {view.kind === "detail" && canWrite && !view.contact.archivedAt && <button onClick={() => navigate({ kind: "form", contact })}>Editar</button>}
      </div>
      {(error || (view.kind === "list" && listError)) && <p className="error" role="alert">{error || listError}</p>}
      {message && <p className="success" role="status">{message}</p>}

      {view.kind === "list" && (
        <section className="panel" aria-label="Lista de contactos">
          <label className="archive-filter"><input type="checkbox" checked={showArchived} onChange={event => setShowArchived(event.target.checked)} /> Incluir archivados</label>
          {loading ? <p className="inset" role="status">Cargando contactos…</p> : listError ?
            <div className="inset"><button className="secondary" onClick={showList}>Volver a intentar</button></div> :
            visibleContacts.length === 0 ? <p className="inset">{contacts.length ? "No hay contactos para mostrar con este filtro." : "Todavía no hay contactos."}</p> :
            <ul className="contact-list">{visibleContacts.map(row => (
              <li key={row.contactId}>
                <button className="contact-row" disabled={busy} onClick={() => openContact(row.contactId)}>
                  <span><strong>{row.name}</strong><small>{[row.phone, row.email].filter(Boolean).join(" · ")}</small></span>
                  <span className="roles">{row.roles.map(role => <span key={role}>{roleLabels[role]}</span>)}{row.archivedAt && <span>Archivado</span>}</span>
                </button>
              </li>
            ))}</ul>}
        </section>
      )}

      {view.kind === "detail" && (<>
        <dl className="panel inset detail">
          <div><dt>Teléfono</dt><dd>{view.contact.phone ?? "Sin teléfono"}</dd></div>
          <div><dt>Correo electrónico</dt><dd>{view.contact.email ?? "Sin correo"}</dd></div>
          <div><dt>Roles</dt><dd className="roles">{view.contact.roles.map(role => <span key={role}>{roleLabels[role]}</span>)}</dd></div>
          <div><dt>Notas</dt><dd className="notes">{view.contact.notes ?? "Sin notas"}</dd></div>
        </dl>
        <div className="property-operations"><ArchiveBadge record={view.contact} />
          <ArchiveAction kind="contacts" id={view.contact.contactId} record={view.contact} done={showList} /></div>
        <p className="property-operations"><Link href={`/consultas?contactId=${view.contact.contactId}`}>Ver consultas y seguimientos de {view.contact.name}</Link></p>
      </>)}

      {view.kind === "form" && (
        <form className="panel inset" onSubmit={save}>
          <fieldset disabled={busy} className="fields">
            <label className="wide">Nombre o razón social<input name="name" required defaultValue={contact?.name} /></label>
            <label>Teléfono<input name="phone" type="tel" defaultValue={contact?.phone ?? ""} /></label>
            <label>Correo electrónico<input name="email" type="email" defaultValue={contact?.email ?? ""} /></label>
            <fieldset className="wide role-options">
              <legend>Roles (elegí al menos uno)</legend>
              {(Object.keys(roleLabels) as Role[]).map(role => (
                <label key={role}><input type="checkbox" name="roles" value={role} defaultChecked={contact?.roles.includes(role)} />{roleLabels[role]}</label>
              ))}
            </fieldset>
            <label className="wide">Notas<textarea name="notes" rows={4} defaultValue={contact?.notes ?? ""} /></label>
            <div className="wide actions">
              <button type="submit">{busy ? "Guardando…" : "Guardar contacto"}</button>
              <button className="secondary" type="button" onClick={() => contact ? navigate({ kind: "detail", contact }) : showList()}>Cancelar</button>
            </div>
          </fieldset>
        </form>
      )}
    </>
  );
}
