"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { ArchiveAction, ArchiveBadge, useCanWrite } from "../session";
import type { ArchiveFields } from "../session";
import { contractRequest } from "../contratos/contracts";
import type { Contract } from "../contratos/contracts";
import { address, formatDate } from "../contratos/filters";
import { jsonRequest, money } from "../propiedades/model";

type AdjustmentInput = { effectiveDate: string; increasePercentage: number; notes: string };
type RentAmounts = {
  previousMonthlyRent: number;
  increasePercentage: number;
  newMonthlyRent: number;
  currency: Contract["currency"];
};
type Preview = RentAmounts & { effectiveDate: string; previousAdjustmentId: number | null };
type Adjustment = RentAmounts & ArchiveFields & { adjustmentId: number; effectiveDate: string; notes: string | null };
type History = {
  today: string;
  monthlyRent: number;
  currentMonthlyRent: number;
  currency: Contract["currency"];
  adjustments: Adjustment[];
  archivedAt?: string | null;
};

const percentage = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 4 });

function Amounts({ row }: { row: RentAmounts }) {
  return <dl className="detail operation-data">
    <div><dt>Alquiler anterior</dt><dd>{money(row.previousMonthlyRent, row.currency)}</dd></div>
    <div><dt>Aumento</dt><dd>{percentage.format(row.increasePercentage)} %</dd></div>
    <div><dt>Nuevo alquiler</dt><dd>{money(row.newMonthlyRent, row.currency)}</dd></div>
  </dl>;
}

function ContractAdjustments({ contractId }: { contractId: number }) {
  const canWrite = useCanWrite();
  const path = "/" + contractId + "/adjustments";
  const [history, setHistory] = useState<History>();
  const [loadError, setLoadError] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [revision, setRevision] = useState(0);
  const [confirmation, setConfirmation] = useState<{ input: AdjustmentInput; preview: Preview }>();
  const [showArchived, setShowArchived] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    contractRequest<History>(path, { signal: controller.signal })
      .then(value => { if (!controller.signal.aborted) setHistory(value); })
      .catch(problem => { if (!controller.signal.aborted) setLoadError(problem.message); });
    return () => controller.abort();
  }, [path, revision]);

  function refresh() {
    setHistory(undefined);
    setLoadError("");
    setRevision(value => value + 1);
  }

  async function calculate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const input = {
      effectiveDate: String(data.get("effectiveDate")),
      increasePercentage: Number(data.get("increasePercentage")),
      notes: String(data.get("notes")),
    };
    setBusy(true);
    setError("");
    setNotice("");
    setConfirmation(undefined);
    try {
      const preview = await contractRequest<Preview>(path + "/preview", jsonRequest("POST", input));
      setConfirmation({ input, preview });
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "No se pudo calcular el aumento.");
    } finally {
      setBusy(false);
    }
  }

  async function save() {
    if (!confirmation || busy) return;
    setBusy(true);
    setError("");
    try {
      await contractRequest<Adjustment>(path, jsonRequest("POST", confirmation));
      setConfirmation(undefined);
      setNotice("Aumento registrado.");
      refresh();
    } catch (problem) {
      setConfirmation(undefined);
      setError(problem instanceof Error ? problem.message : "No se pudo guardar el aumento.");
    } finally {
      setBusy(false);
    }
  }

  async function saveNotes(event: FormEvent<HTMLFormElement>, id: number) {
    event.preventDefault();
    const notes = new FormData(event.currentTarget).get("notes");
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await contractRequest(path + "/" + id + "/notes", jsonRequest("PUT", { notes }));
      setNotice("Notas guardadas.");
      refresh();
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "No se pudieron guardar las notas.");
    } finally { setBusy(false); }
  }

  return <section className="property-operations" aria-label="Aumentos del contrato">
    {notice && <p className="success" role="status">{notice}</p>}
    {error && <p className="error" role="alert">{error}</p>}
    {loadError ? <div className="panel inset"><p role="alert">{loadError}</p>
      <button className="secondary" onClick={refresh}>Volver a intentar</button></div> :
      !history ? <p role="status">Cargando aumentos…</p> : <>
        <dl className="panel inset detail">
          <div><dt>Alquiler mensual inicial</dt><dd>{money(history.monthlyRent, history.currency)}</dd></div>
          <div><dt>Alquiler mensual vigente</dt><dd>{money(history.currentMonthlyRent, history.currency)}</dd></div>
        </dl>
        {canWrite && !history.archivedAt && <form className="panel inset property-operations" onSubmit={calculate}
          onChange={() => { setConfirmation(undefined); setError(""); }}>
          <fieldset className="fields" disabled={busy}>
            <legend>Calcular aumento</legend>
            <label>Porcentaje de aumento
              <input name="increasePercentage" type="number" min="0.0001" max="99999.9999" step="0.0001" required />
            </label>
            <label>Fecha de vigencia<input name="effectiveDate" type="date" required /></label>
            {history.adjustments.some(row => !row.archivedAt) && <p className="wide">
              Elegí una fecha posterior al último aumento sin anular.
            </p>}
            <label className="wide">Notas <textarea name="notes" rows={2} /></label>
            <div className="wide actions"><button type="submit">Calcular</button></div>
          </fieldset>
          {confirmation && <section className="property-operations" aria-label="Vista previa del aumento">
            <h3>Vista previa · {formatDate(confirmation.preview.effectiveDate)}</h3>
            <Amounts row={confirmation.preview} />
            {confirmation.preview.effectiveDate > history.today && <p>El aumento queda programado para esta fecha.</p>}
            <button className="property-operations" type="button" disabled={busy} onClick={save}>Guardar aumento</button>
          </section>}
        </form>}
        <section className="property-operations" aria-labelledby="adjustment-history">
          <div className="heading"><h2 id="adjustment-history">Historial de aumentos</h2></div>
          <label className="archive-filter"><input type="checkbox" checked={showArchived} onChange={event => setShowArchived(event.target.checked)} /> Incluir anulados</label>
          {history.adjustments.filter(row => showArchived || !row.archivedAt).length === 0 && <p className="panel inset">Todavía no hay aumentos registrados.</p>}
          {history.adjustments.filter(row => showArchived || !row.archivedAt).map(row => (
            <article className="panel inset operation" key={row.adjustmentId}>
              <div className="heading">
                <h3>{formatDate(row.effectiveDate)}</h3>
                {row.archivedAt ? <ArchiveBadge record={row} label="Anulado" /> :
                  <span className="roles"><span>{row.effectiveDate > history.today ? "Programado" : "Aplicado"}</span></span>}
              </div>
              <Amounts row={row} />
              {row.notes && <p className="notes">{row.notes}</p>}
              {canWrite && !history.archivedAt && !row.archivedAt && <details>
                <summary>Editar notas</summary>
                <form className="fields" onSubmit={event => void saveNotes(event, row.adjustmentId)}>
                  <label className="wide">Notas<textarea name="notes" defaultValue={row.notes ?? ""} rows={2} /></label>
                  <div className="wide"><button type="submit" disabled={busy}>Guardar notas</button></div>
                </form>
              </details>}
              <ArchiveAction kind="adjustments" id={row.adjustmentId} record={row} annul done={refresh} />
            </article>
          ))}
        </section>
      </>}
  </section>;
}

export default function RentAdjustments({ initialContract }: { initialContract: string }) {
  const [contracts, setContracts] = useState<Contract[]>();
  const [selected, setSelected] = useState(initialContract);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    contractRequest<Contract[]>("", { signal: controller.signal })
      .then(rows => { if (!controller.signal.aborted) setContracts(rows); })
      .catch(problem => { if (!controller.signal.aborted) setError(problem.message); });
    return () => controller.abort();
  }, []);

  const contract = contracts?.find(row => String(row.rentalContractId) === selected);
  return <>
    <div className="heading"><h1>Aumentos de alquiler</h1></div>
    {error ? <p className="error" role="alert">{error}</p> :
      !contracts ? <p role="status">Cargando contratos…</p> :
      contracts.length === 0 ? <p className="panel inset">Todavía no hay contratos.</p> : <>
        <div className="panel inset fields">
          <label className="wide">Contrato
            <select value={contract ? selected : ""} onChange={event => setSelected(event.target.value)}>
              <option value="">Seleccioná un contrato</option>
              {contracts.map(row => <option key={row.rentalContractId} value={row.rentalContractId}>
                #{row.rentalContractId} · {address(row)} · {formatDate(row.startDate)} al {formatDate(row.endDate)}
              </option>)}
            </select>
          </label>
          {contract && <Link href={"/contratos/" + contract.rentalContractId}>Abrir ficha del contrato</Link>}
        </div>
        {contract && <ContractAdjustments key={contract.rentalContractId} contractId={contract.rentalContractId} />}
      </>}
  </>;
}
