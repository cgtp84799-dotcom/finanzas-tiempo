"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { cn } from "@/lib/utils";
import { createClient } from "@/lib/supabase/client";
import {
  LayoutDashboard,
  MessageSquare,
  Wallet,
  Clock,
  Target,
  BarChart3,
  Settings,
  Sparkles,
  LogOut,
  Brain,
  PieChart,
  Church,
} from "lucide-react";

const links = [
  { href: "/dashboard", label: "Inicio", icon: LayoutDashboard },
  { href: "/chat", label: "Chat", icon: MessageSquare },
  { href: "/finanzas", label: "Finanzas", icon: Wallet },
  { href: "/presupuesto", label: "Presupuesto", icon: PieChart },
  { href: "/diezmo", label: "Diezmo", icon: Church, isHoly: true },
  { href: "/tiempo", label: "Tiempo", icon: Clock },
  { href: "/metas", label: "Metas", icon: Target },
  { href: "/reportes", label: "Reportes", icon: BarChart3 },
];

const mobileLinks = [
  { href: "/dashboard", label: "Inicio", icon: LayoutDashboard },
  { href: "/chat", label: "Chat", icon: MessageSquare },
  { href: "/finanzas", label: "Finanzas", icon: Wallet },
  { href: "/presupuesto", label: "Plan", icon: PieChart },
  { href: "/tiempo", label: "Tiempo", icon: Clock },
];

export function AppNav({
  user,
  titheEnabled,
}: {
  user: { email?: string | null; name: string | null };
  titheEnabled?: boolean;
}) {
  const pathname = usePathname();
  const router = useRouter();

  const handleLogout = async () => {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push("/login");
    router.refresh();
  };

  const visibleLinks = links.filter(
    (l) => !(l.href === "/diezmo" && !titheEnabled)
  );

  return (
    <>
      {/* Sidebar desktop */}
      <aside className="hidden md:flex fixed inset-y-0 left-0 w-60 flex-col border-r border-border bg-bg-elevated z-40">
        <div className="px-5 h-14 flex items-center gap-2 border-b border-border">
          <div className="w-7 h-7 rounded-md bg-gradient-to-br from-accent to-accent-hover flex items-center justify-center">
            <Sparkles className="w-4 h-4 text-white" />
          </div>
          <span className="font-semibold">Mayordomo</span>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {visibleLinks.map((link) => {
            const Icon = link.icon;
            const active =
              pathname === link.href || pathname.startsWith(link.href + "/");
            const isHoly = (link as { isHoly?: boolean }).isHoly;
            return (
              <Link
                key={link.href}
                href={link.href}
                className={cn(
                  "flex items-center gap-3 px-3 py-2 rounded-md text-sm transition-colors",
                  active
                    ? isHoly
                      ? "bg-holy-subtle text-holy"
                      : "bg-accent-subtle text-accent"
                    : "text-fg-muted hover:text-fg hover:bg-bg-hover"
                )}
              >
                <Icon className="w-4 h-4" />
                {link.label}
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-border p-3">
          <Link
            href="/configuracion/memoria"
            className={cn(
              "flex items-center gap-3 px-3 py-2 rounded-md text-sm transition-colors mb-1",
              pathname.startsWith("/configuracion/memoria")
                ? "bg-accent-subtle text-accent"
                : "text-fg-muted hover:text-fg hover:bg-bg-hover"
            )}
          >
            <Brain className="w-4 h-4" />
            Recuerdos
          </Link>
          <Link
            href="/configuracion"
            className={cn(
              "flex items-center gap-3 px-3 py-2 rounded-md text-sm transition-colors mb-1",
              pathname === "/configuracion"
                ? "bg-accent-subtle text-accent"
                : "text-fg-muted hover:text-fg hover:bg-bg-hover"
            )}
          >
            <Settings className="w-4 h-4" />
            Configuración
          </Link>
          <div className="px-3 py-2 mt-2">
            <p className="text-xs text-fg-subtle truncate">
              {user.name || user.email}
            </p>
          </div>
          <button
            onClick={handleLogout}
            className="flex items-center gap-3 px-3 py-2 rounded-md text-sm w-full text-fg-muted hover:text-danger hover:bg-bg-hover transition-colors"
          >
            <LogOut className="w-4 h-4" />
            Cerrar sesión
          </button>
        </div>
      </aside>

      {/* Top bar mobile */}
      <header className="md:hidden sticky top-0 z-40 bg-bg-elevated border-b border-border safe-top">
        <div className="px-4 h-14 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-md bg-gradient-to-br from-accent to-accent-hover flex items-center justify-center">
              <Sparkles className="w-4 h-4 text-white" />
            </div>
            <span className="font-semibold text-sm">Mayordomo</span>
          </div>
          <Link href="/configuracion" className="btn-ghost p-2">
            <Settings className="w-4 h-4" />
          </Link>
        </div>
      </header>

      {/* Bottom nav mobile */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 bg-bg-elevated border-t border-border z-40 safe-bottom">
        <div className="grid grid-cols-5 h-16">
          {mobileLinks.map((link) => {
            const Icon = link.icon;
            const active =
              pathname === link.href || pathname.startsWith(link.href + "/");
            return (
              <Link
                key={link.href}
                href={link.href}
                className={cn(
                  "flex flex-col items-center justify-center gap-1 text-xs transition-colors",
                  active ? "text-accent" : "text-fg-subtle"
                )}
              >
                <Icon className="w-5 h-5" />
                <span>{link.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </>
  );
}
