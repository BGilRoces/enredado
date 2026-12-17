"use client";

// La navegación usa <a> (carga completa) a propósito: con <Link> los clicks del
// sidebar a veces quedaban trabados en el navegador sin llegar al servidor.
/* eslint-disable @next/next/no-html-link-for-pages */

import { useState } from "react";
import { cerrarSesion } from "@/lib/auth/actions";
import { SubmitButton } from "@/components/submit-button";

export type Seccion = "inicio" | "cuentas" | "publicar" | "historial" | "ideas" | "edicion" | "calendario" | "configuracion";

const NAV: { href: string; label: string; seccion: Seccion; icon: (props: { className?: string }) => React.ReactNode }[] = [
  { href: "/", label: "Inicio", seccion: "inicio", icon: IconInicio },
  { href: "/cuentas", label: "Cuentas", seccion: "cuentas", icon: IconCuentas },
  { href: "/ideas", label: "Ideas", seccion: "ideas", icon: IconIdeas },
  { href: "/edicion", label: "Edición", seccion: "edicion", icon: IconEdicion },
  { href: "/ideas/calendario", label: "Calendario", seccion: "calendario", icon: IconCalendario },
  { href: "/historial", label: "Historial", seccion: "historial", icon: IconHistorial },
];

/** Sidebar colapsable con navegación, compartida por las páginas autenticadas. En celu se oculta (ver NavegacionMovil). */
export function Sidebar({ active, email }: { active: Seccion; email: string | null }) {
  const [colapsado, setColapsado] = useState(false);

  return (
    <aside
      className={
        "sticky top-0 hidden h-screen shrink-0 flex-col md:flex border-r border-zinc-200 bg-white transition-[width] duration-200 " +
        (colapsado ? "w-16" : "w-56")
      }
    >
      <div className="flex items-center justify-between gap-2 px-4 py-4">
        {!colapsado && (
          <a
            href="/"
            className="bg-gradient-to-r from-indigo-600 to-fuchsia-500 bg-clip-text text-lg font-bold tracking-tight text-transparent"
          >
            enredado
          </a>
        )}
        <button
          type="button"
          onClick={() => setColapsado((valor) => !valor)}
          className="ml-auto shrink-0 rounded-full p-1.5 text-zinc-400 transition-colors hover:bg-zinc-100 hover:text-zinc-900"
          aria-label={colapsado ? "Expandir menú" : "Colapsar menú"}
        >
          <IconChevron className={"h-4 w-4 transition-transform " + (colapsado ? "rotate-180" : "")} />
        </button>
      </div>

      <nav className="flex flex-1 flex-col gap-1 overflow-y-auto px-2 py-2 text-sm">
        {NAV.map((item) => (
          <a
            key={item.href}
            href={item.href}
            title={colapsado ? item.label : undefined}
            className={
              "flex items-center gap-3 rounded-lg px-3 py-2 transition-colors " +
              (colapsado ? "justify-center" : "") +
              " " +
              (item.seccion === active
                ? "bg-indigo-50 font-medium text-indigo-700"
                : "text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900")
            }
          >
            <item.icon className="h-5 w-5 shrink-0" />
            {!colapsado && item.label}
          </a>
        ))}
      </nav>

      <div className="border-t border-zinc-200 px-2 py-3">
        {!colapsado && email && (
          <p className="truncate px-3 pb-2 text-xs text-zinc-400" title={email}>
            {email}
          </p>
        )}
        <a
          href="/configuracion"
          title={colapsado ? "Configuración" : undefined}
          className={
            "flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors " +
            (colapsado ? "justify-center " : "") +
            (active === "configuracion"
              ? "bg-indigo-50 font-medium text-indigo-700"
              : "text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900")
          }
        >
          <IconConfiguracion className="h-5 w-5 shrink-0" />
          {!colapsado && "Configuración"}
        </a>
        <form action={cerrarSesion}>
          <SubmitButton
            title={colapsado ? "Cerrar sesión" : undefined}
            className={
              "flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-zinc-900 " +
              (colapsado ? "justify-center" : "")
            }
          >
            <IconCerrarSesion className="h-5 w-5 shrink-0" />
            {!colapsado && "Cerrar sesión"}
          </SubmitButton>
        </form>
      </div>
    </aside>
  );
}

/**
 * Navegación para celu, en vez del sidebar: barra superior con la marca y las
 * acciones de cuenta (configuración, cerrar sesión), y una barra de pestañas
 * fija abajo con las secciones, al alcance del pulgar.
 */
export function NavegacionMovil({ active }: { active: Seccion }) {
  return (
    <>
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-zinc-200 bg-white/90 px-4 py-2.5 backdrop-blur md:hidden">
        <a
          href="/"
          className="bg-gradient-to-r from-indigo-600 to-fuchsia-500 bg-clip-text text-lg font-bold tracking-tight text-transparent"
        >
          enredado
        </a>
        <div className="flex items-center gap-1">
          <a
            href="/configuracion"
            aria-label="Configuración"
            className={
              "rounded-full p-2 transition-colors " +
              (active === "configuracion" ? "bg-indigo-50 text-indigo-700" : "text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900")
            }
          >
            <IconConfiguracion className="h-5 w-5" />
          </a>
          <form action={cerrarSesion}>
            <SubmitButton
              aria-label="Cerrar sesión"
              className="rounded-full p-2 text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-zinc-900"
            >
              <IconCerrarSesion className="h-5 w-5" />
            </SubmitButton>
          </form>
        </div>
      </header>

      <nav
        aria-label="Secciones"
        className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-6 border-t border-zinc-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden"
      >
        {NAV.map((item) => {
          const activo = item.seccion === active;
          return (
            <a
              key={item.href}
              href={item.href}
              aria-current={activo ? "page" : undefined}
              className={
                "flex flex-col items-center gap-0.5 py-2 text-[11px] transition-colors " +
                (activo ? "font-medium text-indigo-700" : "text-zinc-500")
              }
            >
              <span className={"rounded-full px-3 py-0.5 transition-colors " + (activo ? "bg-indigo-50" : "")}>
                <item.icon className="h-5 w-5" />
              </span>
              {item.label}
            </a>
          );
        })}
      </nav>
    </>
  );
}

function IconInicio({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" className={className}>
      <path d="M4 11.5 12 4l8 7.5" />
      <path d="M6 10v9h12v-9" />
      <path d="M10 19v-5h4v5" />
    </svg>
  );
}

function IconCuentas({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" className={className}>
      <circle cx="12" cy="8" r="3.2" />
      <path d="M5 20c0-4 3-6.5 7-6.5s7 2.5 7 6.5" />
    </svg>
  );
}

function IconIdeas({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" className={className}>
      <circle cx="12" cy="10" r="5.5" />
      <path d="M9.5 18h5" />
      <path d="M10.3 20.5h3.4" />
    </svg>
  );
}

function IconCalendario({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" className={className}>
      <rect x="4" y="6" width="16" height="14" rx="2" />
      <path d="M4 10h16" />
      <path d="M8 4v4" />
      <path d="M16 4v4" />
    </svg>
  );
}

function IconEdicion({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" className={className}>
      <rect x="3.5" y="5.5" width="17" height="13" rx="2" />
      <path d="M10 9.5v5l4.2-2.5L10 9.5Z" />
    </svg>
  );
}

function IconHistorial({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" className={className}>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 7.5v5l3.3 2" />
    </svg>
  );
}

function IconConfiguracion({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" className={className}>
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" />
    </svg>
  );
}

function IconCerrarSesion({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" className={className}>
      <path d="M9 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h3" />
      <path d="M13 16l4-4-4-4" />
      <path d="M17 12H8" />
    </svg>
  );
}

function IconChevron({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={className}>
      <path d="M15 5l-7 7 7 7" />
    </svg>
  );
}
