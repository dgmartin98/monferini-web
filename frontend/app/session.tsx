"use client";

import Link from "next/link";
import { createContext, useContext, useEffect, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import { jsonRequest } from "./propiedades/model";

export const accountRoles = { Administrator: "Administrador", Operator: "Operador", ReadOnly: "Consulta" };
export type Account = { crmAccountId: number; username: string; role: keyof typeof accountRoles; active?: boolean };
export type ArchiveFields = { archivedAt?: string | null; archiveReason?: string | null };

const Session = createContext<Account | null>(null);
export function useSession() { return useContext(Session); }
export function useCanWrite() { const account = useSession(); return Boolean(account && account.role !== "ReadOnly"); }

export async function sessionRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch("/api/" + path, { cache: "no-store", ...init });
  if (response.status === 204) return undefined as T;
  if (response.ok) return response.json();
  const problem = await response.json().catch(() => null);
  const message = response.status === 401 ? "Usuario o contraseña incorrectos, o sesión vencida." :
    response.status === 403 ? "Tu usuario no tiene permiso para esta acción." :
    response.status === 429 ? "Demasiados intentos. Esperá un minuto y volvé a intentar." : "No se pudo completar la operación.";
  throw new Error(problem?.detail ?? message);
}

export function SessionGate({ children }: { children: ReactNode }) {
  const [account, setAccount] = useState<Account | null>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/session", { signal: controller.signal, cache: "no-store" })
      .then(async response => {
        if (response.status === 401) return null;
        if (!response.ok) throw new Error("No se pudo conectar con el CRM.");
        return response.json() as Promise<Account>;
      })
      .then(value => { if (!controller.signal.aborted) setAccount(value); })
      .catch(() => { if (!controller.signal.aborted) setError("No se pudo conectar con el CRM."); });
    return () => controller.abort();
  }, [retry]);

  async function login(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const body = Object.fromEntries(new FormData(event.currentTarget));
      setAccount(await sessionRequest<Account>("session/login", jsonRequest("POST", body)));
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "No se pudo iniciar sesión.");
    } finally { setBusy(false); }
  }

  async function logout() {
    setBusy(true);
    setError("");
    try {
      await sessionRequest("session/logout", { method: "POST" });
      setAccount(null);
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "No se pudo cerrar sesión.");
    } finally { setBusy(false); }
  }

  return <Session.Provider value={account ?? null}>
    <header className="brand"><div className="shell brand-inner">
      <span>Inmobiliaria Monferini</span>
      {account && <nav aria-label="Módulos">
        <Link href="/">Contactos</Link><Link href="/propiedades">Inmuebles</Link>
        <Link href="/contratos">Contratos</Link><Link href="/pagos">Historial de pagos</Link>
        <Link href="/aumentos">Aumentos</Link><Link href="/movimientos">Movimientos</Link>
        <Link href="/consultas">Consultas y seguimientos</Link><Link href="/consultas/importar">Importar Excel</Link>
        {account.role === "Administrator" && <Link href="/usuarios">Usuarios</Link>}
        <button type="button" disabled={busy} onClick={() => void logout()}>Cerrar sesión</button>
      </nav>}
    </div></header>
    <main className="shell">
      {error && <p role="alert" className="error">{error}</p>}
      {account === undefined ? (error ?
        <button onClick={() => { setError(""); setRetry(value => value + 1); }}>Volver a intentar</button> :
        <p role="status">Comprobando sesión…</p>) :
        account ? children : <form className="panel inset" onSubmit={login}>
          <div className="heading"><h1>Iniciar sesión</h1></div>
          <fieldset className="fields" disabled={busy}>
            <label>Usuario<input name="username" autoComplete="username" required maxLength={64} /></label>
            <label>Contraseña<input name="password" type="password" autoComplete="current-password" required maxLength={128} /></label>
            <div className="wide"><button type="submit">Ingresar</button></div>
          </fieldset>
        </form>}
    </main>
  </Session.Provider>;
}

export function ArchiveBadge({ record, label = "Archivado" }: { record: ArchiveFields; label?: string }) {
  if (!record.archivedAt) return null;
  return <span className="roles"><span>{label}{record.archiveReason && " · " + record.archiveReason}</span></span>;
}

export function ArchiveAction({ kind, id, record, annul, done }: {
  kind: string; id: number; record: ArchiveFields; annul?: boolean; done?: () => void;
}) {
  const account = useSession();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const label = annul ? "Anular" : "Archivar";
  if (record.archivedAt || account?.role !== "Administrator") return null;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const { reason } = Object.fromEntries(new FormData(event.currentTarget));
    setBusy(true);
    setError("");
    try {
      await sessionRequest("archives/" + kind + "/" + id, jsonRequest("POST", { reason }));
      setOpen(false);
      if (done) done(); else window.location.reload();
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "No se pudo aplicar la baja.");
    } finally { setBusy(false); }
  }

  if (!open) return <button type="button" className="secondary" onClick={() => setOpen(true)}>{label}</button>;
  return <form className="panel inset" onSubmit={submit}>
    <fieldset className="fields" disabled={busy}>
      <label className="wide">Motivo para {label.toLowerCase()}
        <textarea name="reason" required maxLength={500} rows={2} />
      </label>
      {error && <p role="alert" className="error wide">{error}</p>}
      <div className="actions wide">
        <button type="submit">Confirmar</button>
        <button type="button" className="secondary" onClick={() => setOpen(false)}>Cancelar</button>
      </div>
    </fieldset>
  </form>;
}
