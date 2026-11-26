import type { Owner, Property } from "../propiedades/model";

export function address(row: Pick<Property, "address" | "addressComplement">) {
  return [row.address, row.addressComplement].filter(Boolean).join(" · ");
}

const dateFormatter = new Intl.DateTimeFormat("es-AR", { timeZone: "UTC" });

export function formatDate(value: string) {
  return dateFormatter.format(new Date(value));
}

export function RentalFilters({ properties, contacts, propertyId, contactId, onPropertyChange, onContactChange }: {
  properties: Pick<Property, "propertyId" | "address" | "addressComplement">[];
  contacts: Owner[];
  propertyId?: string;
  contactId?: string;
  onPropertyChange?: (value: string) => void;
  onContactChange?: (value: string) => void;
}) {
  return <>
    <label>Inmueble
      <select name="propertyId" value={propertyId} onChange={event => onPropertyChange?.(event.target.value)}>
        <option value="">Todos los inmuebles</option>
        {properties.map(row => <option key={row.propertyId} value={row.propertyId}>{address(row)}</option>)}
      </select>
    </label>
    <label>Contacto vinculado
      <select name="contactId" value={contactId} onChange={event => onContactChange?.(event.target.value)}>
        <option value="">Todos los contactos</option>
        {contacts.map(row => <option key={row.contactId} value={row.contactId}>{row.name}</option>)}
      </select>
    </label>
  </>;
}
