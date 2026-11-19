import Link from "next/link";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = { title: "CRM | Inmobiliaria Monferini" };

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="es-AR">
      <body>
        <header className="brand"><div className="shell brand-inner"><span>Inmobiliaria Monferini</span><nav aria-label="Módulos"><Link href="/">Contactos</Link><Link href="/propiedades">Inmuebles</Link></nav></div></header>
        <main className="shell">{children}</main>
      </body>
    </html>
  );
}
