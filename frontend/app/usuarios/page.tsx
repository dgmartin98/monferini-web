"use client";

import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { accountRoles, sessionRequest, useSession } from "../session";
import type { Account } from "../session";
import { Options } from "../propiedades/forms";
import { jsonRequest } from "../propiedades/model";

export default function AccountsPage() {
  const user = useSession();
  const [accounts, setAccounts] = useState<Account[]>();
  const [editor, setEditor] = useState<Account | "new">();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (user?.role !== "Administrator") return;
    const controller = new AbortController();
    sessionRequest<Account[]>("accounts", { signal: controller.signal })
      .then(rows => { if (!controller.signal.aborted) setAccounts(rows); })
      .catch(problem => { if (!controller.signal.aborted) setError(problem.message); });
    return () => controller.abort();
  }, [user]);

  if (user?.role !== "Administrator") return <p role="alert">Solo los administradores pueden gestionar usuarios.</p>;
  const row = editor === "new" ? undefined : editor;
  const self = row?.crmAccountId === user.crmAccountId;

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setBusy(true);
    setError("");
    try {
      const saved = await sessionRequest<Account>("accounts" + (row ? "/" + row.crmAccountId : ""), jsonRequest(row ? "PUT" : "POST", {
        username: data.get("username"), password: data.get("password") || null,
        role: self ? "Administrator" : data.get("role"), active: self || data.has("active"),
      }));
      if (self) { window.location.reload(); return; }
      setAccounts(previous => [...(previous ?? []).filter(value => value.crmAccountId !== saved.crmAccountId), saved]
        .sort((a, b) => a.username.localeCompare(b.username)));
      setEditor(undefined);
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "No se pudo guardar el usuario.");
    } finally { setBusy(false); }
  }

  return <>
    <div className="heading"><h1>Usuarios</h1><button disabled={!accounts || busy}
      onClick={() => { setError(""); setEditor("new"); }}>Nuevo usuario</button></div>
    {error && <p role="alert" className="error">{error}</p>}
    {editor && <form className="panel inset" key={row?.crmAccountId ?? "new"} onSubmit={save}>
      <fieldset className="fields" disabled={busy}>
        <label>Usuario<input name="username" defaultValue={row?.username} required minLength={3} maxLength={64} /></label>
        <label>{row ? "Nueva contraseña (opcional)" : "Contraseña"}
          <input name="password" type="password" autoComplete="new-password" required={!row} minLength={12} maxLength={128} />
        </label>
        <label>Rol<select name="role" defaultValue={row?.role ?? "ReadOnly"} disabled={self}><Options labels={accountRoles} /></select></label>
        <div className="role-options"><label><input type="checkbox" name="active" defaultChecked={row?.active ?? true} disabled={self} /> Activo</label></div>
        <div className="actions wide">
          <button type="submit">Guardar usuario</button>
          <button type="button" className="secondary" onClick={() => setEditor(undefined)}>Cancelar</button>
        </div>
      </fieldset>
    </form>}
    {!accounts && !error && <p role="status">Cargando usuarios…</p>}
    {accounts && <ul className="panel contact-list property-operations">
      {accounts.map(account => <li key={account.crmAccountId}>
        <button className="contact-row" disabled={busy} onClick={() => { setError(""); setEditor(account); }}>
          <strong>{account.username}</strong><span>{accountRoles[account.role]} · {account.active ? "Activo" : "Inactivo"}</span>
        </button>
      </li>)}
    </ul>}
  </>;
}
