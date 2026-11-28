"use client";

import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import type { ReactNode } from "react";
import { ArchiveAction, ArchiveBadge, useCanWrite } from "../session";
import type { ArchiveFields } from "../session";
import { Options } from "../propiedades/forms";
import { currencies, jsonRequest, money } from "../propiedades/model";
import { formatDate } from "./filters";

export const obligationStatuses = { Pending: "Pendiente", Partial: "Parcial", Paid: "Pagado", Overdue: "Vencido", Voided: "Anulada" };

type Payment = ArchiveFields & {
  paymentId: number;
  amount: number;
  paidAt: string;
  paymentMethod: string | null;
  receiptReference: string | null;
  notes: string | null;
};

export type Obligation = ArchiveFields & {
  obligationId: number;
  concept: string;
  period: string | null;
  amount: number;
  currency: keyof typeof currencies;
  dueDate: string;
  notes: string | null;
  balance: number;
  status: keyof typeof obligationStatuses;
  payments: Payment[];
};

type Form = { kind: "obligation"; row?: Obligation } | { kind: "payment"; row: Obligation; payment?: Payment };

export async function obligationRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, { cache: "no-store", ...init });
  if (response.ok) return response.json();
  if (response.status === 404) throw new Error("El contrato o la obligación ya no está disponible.");
  const problem = await response.json().catch(() => null);
  if (problem?.errors) throw new Error(Object.values(problem.errors).flat().join(" "));
  throw new Error("No se pudo completar la operación. Revisá que la API y SQL Server estén activos.");
}

export function PaymentList({ row, actions, showArchived = false }: { row: Obligation; actions?: (payment: Payment) => ReactNode; showArchived?: boolean }) {
  return <ul>
    {row.payments.filter(payment => showArchived || !payment.archivedAt).map(payment => (
      <li key={payment.paymentId}>
        {formatDate(payment.paidAt)} · {money(payment.amount, row.currency)}
        {payment.paymentMethod && " · " + payment.paymentMethod}
        {payment.receiptReference && " · Comprobante " + payment.receiptReference}
        {payment.notes && <div className="notes">{payment.notes}</div>}
        <ArchiveBadge record={payment} label="Anulado" />
        {actions?.(payment)}
      </li>
    ))}
  </ul>;
}

export function ContractObligations({ contractId, readOnly = false }: { contractId: number; readOnly?: boolean }) {
  const canWrite = useCanWrite() && !readOnly;
  const path = "/api/rental-contracts/" + contractId + "/obligations";
  const [rows, setRows] = useState<Obligation[]>([]);
  const [form, setForm] = useState<Form | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [revision, setRevision] = useState(0);
  const [showArchived, setShowArchived] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    obligationRequest<Obligation[]>(path, { signal: controller.signal })
      .then(value => { if (!controller.signal.aborted) setRows(value); })
      .catch(problem => { if (!controller.signal.aborted) setLoadError(problem.message); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [path, revision]);

  function open(next: Form | null) {
    setError("");
    setNotice("");
    setForm(next);
  }

  function refresh() {
    setLoadError("");
    setLoading(true);
    setRevision(value => value + 1);
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!form || busy) return;
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    const edit = form.kind === "payment" ? form.payment : form.row;
    const destination = form.kind === "payment" ?
      path + "/" + form.row.obligationId + "/payments" + (form.payment ? "/" + form.payment.paymentId : "") :
      path + (form.row ? "/" + form.row.obligationId : "");
    setBusy(true);
    setError("");
    try {
      const saved = await obligationRequest<Obligation>(destination, jsonRequest(edit ? "PUT" : "POST", fields));
      setRows(previous => [...previous.filter(row => row.obligationId !== saved.obligationId), saved]
        .sort((left, right) => left.dueDate.localeCompare(right.dueDate) || left.obligationId - right.obligationId));
      setNotice(edit ? "Cambios guardados." : form.kind === "payment" ? "Pago registrado." : "Obligación registrada.");
      setForm(null);
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "No se pudo guardar.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="property-operations" aria-label="Obligaciones y pagos">
      <div className="heading">
        <h2>Obligaciones y pagos</h2>
        {canWrite && <button disabled={loading || busy || form !== null || Boolean(loadError)}
          onClick={() => open({ kind: "obligation" })}>Nueva obligación</button>}
      </div>
      {notice && <p role="status" className="success">{notice}</p>}
      {loadError && <p role="alert" className="error">{loadError}</p>}
      {loadError && <button className="secondary" onClick={refresh}>Volver a intentar</button>}
      <label className="archive-filter"><input type="checkbox" checked={showArchived} onChange={event => setShowArchived(event.target.checked)} /> Incluir anulados</label>
      {loading && <p className="panel inset" role="status">Cargando obligaciones…</p>}
      {!loading && !loadError && rows.filter(row => showArchived || !row.archivedAt).length === 0 && !form &&
        <p className="panel inset">Todavía no hay obligaciones.</p>}

      {form && (
        <form className="panel inset operation" onSubmit={save}>
          <div className="heading">
            <h3>{form.kind === "obligation" ? (form.row ? "Editar obligación" : "Nueva obligación") :
              (form.payment ? "Editar pago · " : "Registrar pago · ") + form.row.concept}</h3>
          </div>
          {error && <p role="alert" className="error">{error}</p>}
          <fieldset className="fields" disabled={busy}>
            {form.kind === "obligation" ? <>
              <label className="wide">Concepto<input name="concept" maxLength={120} required defaultValue={form.row?.concept} placeholder="Alquiler, expensas, depósito…" /></label>
              <label>Período<input name="period" placeholder="AAAA-MM" maxLength={7} pattern="[0-9]{4}-(0[1-9]|1[0-2])" defaultValue={form.row?.period ?? ""} /></label>
              <label>Vencimiento<input name="dueDate" type="date" required defaultValue={form.row?.dueDate} /></label>
              <label>Importe<input name="amount" type="number" required min="0.01" step="0.01" defaultValue={form.row?.amount} /></label>
              <label>Moneda<select name="currency" required defaultValue={form.row?.currency ?? ""}>
                <option value="" disabled>Seleccioná la moneda</option><Options labels={currencies} />
              </select></label>
            </> : <>
              <label>Importe ({form.row.currency})<input name="amount" type="number" required min="0.01" max={(form.row.balance + (form.payment?.amount ?? 0)).toFixed(2)} step="0.01" defaultValue={form.payment?.amount} /></label>
              <label>Fecha del pago<input name="paidAt" type="date" required defaultValue={form.payment?.paidAt} /></label>
              <label>Medio de pago<input name="paymentMethod" defaultValue={form.payment?.paymentMethod ?? ""} /></label>
              <label>Referencia al comprobante<input name="receiptReference" defaultValue={form.payment?.receiptReference ?? ""} /></label>
            </>}
            <label className="wide">Notas<textarea name="notes" rows={2} defaultValue={(form.kind === "payment" ? form.payment?.notes : form.row?.notes) ?? ""} /></label>
            <div className="wide actions">
              <button type="submit">{busy ? "Guardando…" : "Guardar"}</button>
              <button type="button" className="secondary" onClick={() => open(null)}>Cancelar</button>
            </div>
          </fieldset>
        </form>
      )}

      {rows.filter(row => showArchived || !row.archivedAt).map(row => (
        <article key={row.obligationId} className="panel inset operation">
          <div className="heading">
            <h3>{row.concept}{row.period && " · " + row.period}</h3>
            {canWrite && !row.archivedAt && <div className="actions">
              <button className="secondary" disabled={busy || form !== null} onClick={() => open({ kind: "obligation", row })}>Editar obligación</button>
              {row.balance > 0 && <button className="secondary" disabled={busy || form !== null}
                onClick={() => open({ kind: "payment", row })}>Registrar pago</button>}
            </div>}
          </div>
          <dl className="detail operation-data">
            <div><dt>Importe</dt><dd>{money(row.amount, row.currency)}</dd></div>
            <div><dt>Saldo pendiente</dt><dd>{money(row.balance, row.currency)}</dd></div>
            <div><dt>Vencimiento</dt><dd>{formatDate(row.dueDate)}</dd></div>
            <div><dt>Estado</dt><dd>{obligationStatuses[row.status]}</dd></div>
            {row.notes && <div className="wide"><dt>Notas</dt><dd className="notes">{row.notes}</dd></div>}
          </dl>
          <ArchiveBadge record={row} label="Anulada" />
          {!form && <ArchiveAction kind="obligations" id={row.obligationId} record={row} annul done={refresh} />}
          {row.payments.length > 0 && <>
            <h4>Pagos registrados</h4>
            <PaymentList row={row} showArchived={showArchived} actions={payment => !form && !payment.archivedAt && <div className="actions">
              {canWrite && !row.archivedAt && <button className="secondary" onClick={() => open({ kind: "payment", row, payment })}>Editar pago</button>}
              <ArchiveAction kind="payments" id={payment.paymentId} record={payment} annul done={refresh} />
            </div>} />
          </>}
        </article>
      ))}
    </section>
  );
}
