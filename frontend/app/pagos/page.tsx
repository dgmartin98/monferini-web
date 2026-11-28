"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArchiveBadge } from "../session";
import type { FormEvent } from "react";
import { contactRequest } from "../contacts";
import { address, formatDate, RentalFilters } from "../contratos/filters";
import { obligationRequest, obligationStatuses, PaymentList } from "../contratos/obligations";
import type { Obligation } from "../contratos/obligations";
import { Options } from "../propiedades/forms";
import { money, propertyRequest } from "../propiedades/model";
import type { Owner, Property } from "../propiedades/model";

type HistoryRow = Pick<Property, "address" | "addressComplement"> & {
  rentalContractId: number;
  obligation: Obligation;
};

export default function PaymentHistoryPage() {
  const [properties, setProperties] = useState<Property[]>([]);
  const [contacts, setContacts] = useState<Owner[]>([]);
  const [optionsError, setOptionsError] = useState("");
  const [query, setQuery] = useState({ params: "" });
  const [result, setResult] = useState<{ query: typeof query; rows: HistoryRow[]; error?: string }>();
  const [showArchived, setShowArchived] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    const init = { signal: controller.signal };
    Promise.all([propertyRequest<Property[]>("", init), contactRequest<Owner[]>("", init)])
      .then(([properties, contacts]) => {
        if (controller.signal.aborted) return;
        setProperties(properties);
        setContacts(contacts);
      })
      .catch(() => {
        if (!controller.signal.aborted) setOptionsError("No se pudieron cargar los inmuebles y contactos. Recargá la página para volver a intentarlo.");
      });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    obligationRequest<HistoryRow[]>("/api/rental-contracts/payment-history?" + query.params, { signal: controller.signal })
      .then(rows => { if (!controller.signal.aborted) setResult({ query, rows }); })
      .catch(problem => {
        if (!controller.signal.aborted) setResult({ query, rows: [], error: problem.message });
      });
    return () => controller.abort();
  }, [query]);

  function filter(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const params = new URLSearchParams();
    for (const [name, value] of new FormData(event.currentTarget)) {
      if (typeof value === "string" && value) params.set(name, value);
    }
    setQuery({ params: params.toString() });
  }

  const current = result?.query === query ? result : undefined;

  return <>
    <div className="heading"><h1>Historial de pagos</h1></div>
    <form className="panel inset property-operations" onSubmit={filter} onReset={() => setQuery({ params: "" })}>
      <fieldset className="fields">
        <legend>Filtros del historial</legend>
        <label className="archive-filter"><input type="checkbox" checked={showArchived} onChange={event => setShowArchived(event.target.checked)} /> Incluir anulados</label>
        <RentalFilters properties={properties} contacts={contacts} />
        <label>Período<input name="period" placeholder="AAAA-MM" maxLength={7} pattern="[0-9]{4}-(0[1-9]|1[0-2])" /></label>
        <label>Estado de la obligación
          <select name="status"><option value="">Todos los estados</option><Options labels={obligationStatuses} /></select>
        </label>
        <label>Vencimiento desde<input type="date" name="dueFrom" /></label>
        <label>Vencimiento hasta<input type="date" name="dueTo" /></label>
        <label>Fecha de pago desde<input type="date" name="paidFrom" /></label>
        <label>Fecha de pago hasta<input type="date" name="paidTo" /></label>
        <div className="wide actions">
          <button type="submit">Aplicar filtros</button>
          <button type="reset" className="secondary">Limpiar filtros</button>
        </div>
      </fieldset>
      {optionsError && <p role="alert" className="error">{optionsError}</p>}
    </form>
    <section className="property-operations" aria-label="Resultados del historial">
      {!current ? <p role="status" className="panel inset">Cargando historial…</p> :
        current.error ? <p role="alert" className="error">{current.error}</p> :
          current.rows.filter(({ obligation }) => showArchived || !obligation.archivedAt).length === 0 ? <p className="panel inset">No se encontraron obligaciones con estos filtros.</p> :
        <>
          {(new URLSearchParams(query.params).has("paidFrom") || new URLSearchParams(query.params).has("paidTo")) &&
            <p>Se muestran las obligaciones con algún pago en las fechas elegidas, junto con todos sus pagos registrados.</p>}
          {current.rows.filter(({ obligation }) => showArchived || !obligation.archivedAt).map(({ obligation: row, ...contract }) => (
            <article key={row.obligationId} className="panel inset operation">
              <div className="heading">
                <div>
                  <h3>{row.concept}{row.period && " · " + row.period}</h3>
                  <p>{address(contract)}</p>
                </div>
                <Link href={"/contratos/" + contract.rentalContractId}>Abrir contrato #{contract.rentalContractId}</Link>
              </div>
              <dl className="detail operation-data">
                <div><dt>Vencimiento</dt><dd>{formatDate(row.dueDate)}</dd></div>
                <div><dt>Estado</dt><dd>{obligationStatuses[row.status]}</dd></div>
                <div><dt>Importe de la obligación</dt><dd>{money(row.amount, row.currency)}</dd></div>
                <div><dt>Saldo pendiente</dt><dd>{money(row.balance, row.currency)}</dd></div>
              </dl>
              <ArchiveBadge record={row} label="Anulada" />
              <h4>Pagos registrados</h4>
              {row.payments.filter(payment => showArchived || !payment.archivedAt).length ? <PaymentList row={row} showArchived={showArchived} /> : <p>Sin pagos registrados.</p>}
            </article>
          ))}
        </>}
    </section>
  </>;
}
