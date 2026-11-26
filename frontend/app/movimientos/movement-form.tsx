import { useState } from "react";
import type { FormEvent } from "react";
import { roleLabels } from "../contacts";
import type { Contact } from "../contacts";
import { Options } from "../propiedades/forms";
import { currencies } from "../propiedades/model";
import { movementTypes } from "./model";
import type { Movement } from "./model";

export function ContactOptions({ contacts }: { contacts: Contact[] }) {
  return <>{contacts.map(contact => (
    <option key={contact.contactId} value={contact.contactId}>{contact.name}</option>
  ))}</>;
}

export function MovementForm({ row, contacts, busy, save, cancel }: {
  row?: Movement;
  contacts: Contact[];
  busy: boolean;
  save: (data: unknown) => void;
  cancel: () => void;
}) {
  const [contactId, setContactId] = useState(String(row?.contactId ?? ""));
  const roles = contacts.find(contact => String(contact.contactId) === contactId)?.roles ?? [];

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget));
    save({
      ...values,
      amount: Number(values.amount),
      contactId: values.contactId ? Number(values.contactId) : null,
      contactRoleCode: values.contactRoleCode || null,
    });
  }

  return <form className="panel inset" onSubmit={submit}>
    <fieldset className="fields" disabled={busy}>
      <label>Tipo
        <select name="movementType" required defaultValue={row?.movementType ?? ""}>
          <option value="" disabled>Seleccioná el tipo</option><Options labels={movementTypes} />
        </select>
      </label>
      <label>Fecha del movimiento
        <input type="date" name="movementDate" required defaultValue={row?.movementDate} />
      </label>
      <label>Concepto<input name="concept" required maxLength={120} defaultValue={row?.concept} /></label>
      <label>Categoría<input name="category" defaultValue={row?.category ?? ""} /></label>
      <label>Importe<input name="amount" type="number" required min="0.01" step="0.01" defaultValue={row?.amount} /></label>
      <label>Moneda
        <select name="currency" required defaultValue={row?.currency ?? ""}>
          <option value="" disabled>Seleccioná la moneda</option><Options labels={currencies} />
        </select>
      </label>
      <label>Contacto
        <select name="contactId" value={contactId} onChange={event => setContactId(event.target.value)}>
          <option value="">Sin contacto</option><ContactOptions contacts={contacts} />
        </select>
      </label>
      <label>Rol del contacto
        <select key={contactId} name="contactRoleCode" disabled={!contactId}
          defaultValue={contactId === String(row?.contactId) ? row?.contactRoleCode ?? "" : ""}>
          <option value="">Sin rol</option>
          {roles.map(role => <option key={role} value={role}>{roleLabels[role]}</option>)}
        </select>
      </label>
      <label>Medio de pago<input name="paymentMethod" defaultValue={row?.paymentMethod ?? ""} /></label>
      <label>Referencia del comprobante<input name="receiptReference" defaultValue={row?.receiptReference ?? ""} /></label>
      <label className="wide">Notas<textarea name="notes" rows={3} defaultValue={row?.notes ?? ""} /></label>
      <div className="wide actions">
        <button type="submit">{busy ? "Guardando…" : "Guardar movimiento"}</button>
        <button type="button" className="secondary" onClick={cancel}>Cancelar</button>
      </div>
    </fieldset>
  </form>;
}
