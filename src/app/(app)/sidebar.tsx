"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { signOut } from "../(auth)/actions";
import { cn } from "@/components/ui";

type NavItem = { href: string; label: string; icon: React.ReactNode; adminOnly?: boolean };

const Icon = ({ children }: { children: React.ReactNode }) => (
  <svg viewBox="0 0 24 24" className="size-[18px] shrink-0" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    {children}
  </svg>
);

const NAV: NavItem[] = [
  {
    href: "/",
    label: "Dashboard",
    icon: (
      <Icon>
        <rect x="3" y="3" width="7" height="9" rx="1" />
        <rect x="14" y="3" width="7" height="5" rx="1" />
        <rect x="14" y="12" width="7" height="9" rx="1" />
        <rect x="3" y="16" width="7" height="5" rx="1" />
      </Icon>
    ),
  },
  {
    href: "/assets",
    label: "Assets",
    icon: (
      <Icon>
        <rect x="2" y="4" width="20" height="12" rx="2" />
        <path d="M2 20h20" />
      </Icon>
    ),
  },
  {
    href: "/receive",
    label: "Receive",
    icon: (
      <Icon>
        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
        <path d="M14 2v6h6M12 18v-6M9 15l3 3 3-3" />
      </Icon>
    ),
  },
  {
    href: "/people",
    label: "People",
    icon: (
      <Icon>
        <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
        <circle cx="9" cy="7" r="4" />
        <path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />
      </Icon>
    ),
  },
  {
    href: "/import",
    label: "Import / Export",
    adminOnly: true,
    icon: (
      <Icon>
        <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
        <path d="m7 10 5 5 5-5M12 15V3" />
      </Icon>
    ),
  },
  {
    href: "/audit",
    label: "Audit log",
    adminOnly: true,
    icon: (
      <Icon>
        <path d="M12 8v4l2.5 2.5" />
        <path d="M3.05 11a9 9 0 1 1 .5 4M3 4v5h5" />
      </Icon>
    ),
  },
  {
    href: "/settings",
    label: "Settings",
    adminOnly: true,
    icon: (
      <Icon>
        <path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" />
        <circle cx="12" cy="12" r="3" />
      </Icon>
    ),
  },
];

export function Sidebar({ member }: { member: { fullName: string; email: string; role: "admin" | "staff" } }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const items = NAV.filter((n) => !n.adminOnly || member.role === "admin");
  const isActive = (href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href));
  const initials = (member.fullName || member.email).split(/[\s@.]+/).filter(Boolean).slice(0, 2).map((p) => p[0]?.toUpperCase()).join("");

  return (
    <aside className="bg-sidebar text-sidebar-text md:sticky md:top-0 md:flex md:h-screen md:w-56 md:shrink-0 md:flex-col">
      <div className="flex h-14 items-center justify-between px-4">
        <Link href="/" className="flex items-center gap-2.5 rounded-md">
          <span className="grid size-8 place-items-center rounded-md bg-white/10 ring-1 ring-white/15">
            <svg viewBox="0 0 24 24" className="size-[18px] text-white" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
              <rect x="2" y="4" width="20" height="12" rx="2" />
              <path d="M2 20h20M9 8h6" />
            </svg>
          </span>
          <span className="leading-tight">
            <span className="block text-[14px] font-semibold text-white">Asset Inventory</span>
            <span className="block text-[11px] text-sidebar-muted">IT Operations</span>
          </span>
        </Link>
        <button
          type="button"
          className="grid size-10 place-items-center rounded-md text-white hover:bg-sidebar-hover md:hidden"
          onClick={() => setOpen((v) => !v)}
          aria-label={open ? "Close menu" : "Open menu"}
          aria-expanded={open}
        >
          <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
            {open ? <path d="M6 6l12 12M18 6 6 18" /> : <path d="M4 6h16M4 12h16M4 18h16" />}
          </svg>
        </button>
      </div>

      <div className={cn("flex-1 flex-col md:flex", open ? "flex" : "hidden")}>
        <p className="px-5 pt-3 pb-2 text-[10px] font-semibold tracking-[0.14em] text-sidebar-muted uppercase">Menu</p>
        <nav className="flex flex-col gap-0.5 px-2.5" aria-label="Main">
          {items.map((item) => {
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setOpen(false)}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "relative flex h-10 items-center gap-3 rounded-md px-3 text-[13px] transition-colors duration-150",
                  active ? "bg-white/10 font-medium text-white" : "text-sidebar-text/80 hover:bg-sidebar-hover hover:text-white"
                )}
              >
                {active ? <span aria-hidden className="absolute top-2 bottom-2 -left-2.5 w-[3px] rounded-r bg-[#60a5fa]" /> : null}
                {item.icon}
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="mt-auto border-t border-white/10 p-3">
          <div className="flex items-center gap-1">
            <Link
              href="/account"
              onClick={() => setOpen(false)}
              aria-current={pathname === "/account" ? "page" : undefined}
              className={cn(
                "flex min-w-0 flex-1 items-center gap-2.5 rounded-md px-2 py-1.5 transition-colors duration-150 hover:bg-sidebar-hover",
                pathname === "/account" && "bg-white/10"
              )}
              title="My account"
            >
            <span className="grid size-8 shrink-0 place-items-center rounded-full bg-[#1e40af] font-mono text-[11px] font-semibold text-white">{initials || "?"}</span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13px] font-medium text-white">{member.fullName || member.email.split("@")[0]}</p>
              <p className="truncate text-[11px] text-sidebar-muted">{member.role === "admin" ? "Admin" : "Staff"} · My account</p>
            </div>
            </Link>
            <form action={signOut}>
              <button type="submit" className="grid size-9 place-items-center rounded-md text-sidebar-muted hover:bg-sidebar-hover hover:text-white" aria-label="Sign out" title="Sign out">
                <svg viewBox="0 0 24 24" className="size-[18px]" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9" />
                </svg>
              </button>
            </form>
          </div>
        </div>
      </div>
    </aside>
  );
}
