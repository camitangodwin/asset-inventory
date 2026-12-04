import type { ReactNode } from "react";

const FEATURES = [
  "Every laptop, monitor and camera in one list",
  "Assign, loan and return with full history",
  "Live dashboard by model, status and department",
];

export function AuthShell({ title, subtitle, children }: { title: string; subtitle?: string; children: ReactNode }) {
  return (
    <main className="grid min-h-screen lg:grid-cols-[1.05fr_1fr]">
      <section className="relative hidden overflow-hidden bg-sidebar p-12 text-sidebar-text lg:flex lg:flex-col">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 opacity-[0.07]"
          style={{
            backgroundImage: "linear-gradient(#fff 1px, transparent 1px), linear-gradient(90deg, #fff 1px, transparent 1px)",
            backgroundSize: "32px 32px",
          }}
        />
        <div className="relative flex items-center gap-2.5">
          <span className="grid size-9 place-items-center rounded-md bg-white/10 ring-1 ring-white/15">
            <svg viewBox="0 0 24 24" className="size-5 text-white" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
              <rect x="2" y="4" width="20" height="12" rx="2" />
              <path d="M2 20h20M9 8h6" />
            </svg>
          </span>
          <span className="text-[15px] font-semibold text-white">Asset Inventory</span>
        </div>

        <div className="relative mt-auto max-w-md">
          <p className="font-mono text-[11px] tracking-[0.18em] text-[#60a5fa] uppercase">IT Operations</p>
          <h2 className="mt-3 text-3xl leading-tight font-semibold text-white">Know where every device is, and who has it.</h2>
          <ul className="mt-8 flex flex-col gap-3 text-[14px]">
            {FEATURES.map((f) => (
              <li key={f} className="flex items-start gap-3">
                <svg viewBox="0 0 24 24" className="mt-0.5 size-4 shrink-0 text-[#60a5fa]" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden>
                  <path d="M20 6 9 17l-5-5" />
                </svg>
                {f}
              </li>
            ))}
          </ul>
        </div>
        <p className="relative mt-12 text-[12px] text-sidebar-muted">Internal tool · authorized IT staff only</p>
      </section>

      <section className="flex items-center justify-center px-4 py-12">
        <div className="w-full max-w-sm">
          <div className="mb-8 flex items-center gap-2.5 lg:hidden">
            <span className="grid size-9 place-items-center rounded-md bg-sidebar">
              <svg viewBox="0 0 24 24" className="size-5 text-white" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
                <rect x="2" y="4" width="20" height="12" rx="2" />
                <path d="M2 20h20M9 8h6" />
              </svg>
            </span>
            <span className="text-[15px] font-semibold">Asset Inventory</span>
          </div>
          <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
          {subtitle ? <p className="mt-1.5 text-[14px] text-muted">{subtitle}</p> : null}
          <div className="mt-7">{children}</div>
        </div>
      </section>
    </main>
  );
}
