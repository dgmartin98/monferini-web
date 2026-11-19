"use client";

import type { FormEvent } from "react";
import type { Operation, Owner, Property } from "./model";
import { areaFields, currencies, integerFields, operationTypes, propertyTypes, statuses, textFields } from "./model";

type FormProps = {
  busy: boolean;
  onSave: (data: unknown) => void;
  onCancel: () => void;
};

export function Options({ labels }: { labels: Record<string, string> }) {
  return Object.entries(labels).map(([value, label]) => <option key={value} value={value}>{label}</option>);
}

function optionalNumber(data: FormData, name: string) {
  const value = data.get(name);
  return value === null || value === "" ? null : Number(value);
}

function FormActions({ busy, onCancel }: Pick<FormProps, "busy" | "onCancel">) {
  return (
    <div className="wide actions">
      <button type="submit">{busy ? "Guardando…" : "Guardar"}</button>
      <button type="button" className="secondary" onClick={onCancel}>Cancelar</button>
    </div>
  );
}

export function PropertyForm({ row, contacts, busy, onSave, onCancel }: FormProps & { row?: Property; contacts: Owner[] }) {
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    onSave({
      ...Object.fromEntries(Object.keys(textFields).map(name => [name, data.get(name)])),
      ...Object.fromEntries([...Object.keys(integerFields), ...Object.keys(areaFields)]
        .map(name => [name, optionalNumber(data, name)])),
      propertyType: data.get("propertyType"),
      notes: data.get("notes"),
      ownerIds: data.getAll("owners").map(Number),
    });
  }

  return (
    <form className="panel inset" onSubmit={submit}>
      <fieldset className="fields" disabled={busy}>
        <label>Tipo de inmueble
          <select name="propertyType" required defaultValue={row?.propertyType ?? ""}>
            <option value="" disabled>Seleccionar</option><Options labels={propertyTypes} />
          </select>
        </label>
        {(Object.keys(textFields) as (keyof typeof textFields)[]).map(name => (
          <label key={name}>{textFields[name]}<input name={name} required={name === "address"} defaultValue={row?.[name] ?? ""} /></label>
        ))}
        {(Object.keys(integerFields) as (keyof typeof integerFields)[]).map(name => (
          <label key={name}>{integerFields[name]}
            <input name={name} type="number" min="0" max="2147483647" step="1" defaultValue={row?.[name] ?? ""} />
          </label>
        ))}
        {(Object.keys(areaFields) as (keyof typeof areaFields)[]).map(name => (
          <label key={name}>{areaFields[name]}
            <input name={name} type="number" min="0" step="0.01" defaultValue={row?.[name] ?? ""} />
          </label>
        ))}
        <fieldset className="wide">
          <legend>Propietarios</legend>
          {contacts.length === 0 ? <p>Creá un contacto para poder vincularlo.</p> : (
            <div className="role-options owner-options">
              {contacts.map(owner => (
                <label key={owner.contactId}>
                  <input type="checkbox" name="owners" value={owner.contactId}
                    defaultChecked={row?.owners.some(item => item.contactId === owner.contactId)} />
                  {owner.name}
                </label>
              ))}
            </div>
          )}
        </fieldset>
        <label className="wide">Notas<textarea name="notes" rows={4} defaultValue={row?.notes ?? ""} /></label>
        <FormActions busy={busy} onCancel={onCancel} />
      </fieldset>
    </form>
  );
}

export function OperationForm({ row, busy, onSave, onCancel }: FormProps & { row?: Operation }) {
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    onSave({ ...Object.fromEntries(data), price: optionalNumber(data, "price"), expensesAmount: optionalNumber(data, "expensesAmount") });
  }

  return (
    <form className="panel inset" onSubmit={submit}>
      <fieldset className="fields" disabled={busy}>
        <label>Operación<select name="operationType" defaultValue={row?.operationType}><Options labels={operationTypes} /></select></label>
        <label>Estado<select name="status" defaultValue={row?.status}><Options labels={statuses} /></select></label>
        <label>Precio<input name="price" required type="number" min="0.01" step="0.01" defaultValue={row?.price} /></label>
        <label>Moneda<select name="currency" defaultValue={row?.currency}><Options labels={currencies} /></select></label>
        <label>Expensas<input name="expensesAmount" type="number" min="0" step="0.01" defaultValue={row?.expensesAmount ?? ""} /></label>
        <label className="wide">Enlace de publicación<input name="publicationUrl" type="url" defaultValue={row?.publicationUrl ?? ""} /></label>
        <label className="wide">Notas<textarea name="notes" rows={4} defaultValue={row?.notes ?? ""} /></label>
        <FormActions busy={busy} onCancel={onCancel} />
      </fieldset>
    </form>
  );
}
