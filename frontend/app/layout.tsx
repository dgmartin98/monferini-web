import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";
import { SessionGate } from "./session";

export const metadata: Metadata = { title: "CRM | Inmobiliaria Monferini" };

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="es-AR">
      <body>
        <SessionGate>{children}</SessionGate>
      </body>
    </html>
  );
}
