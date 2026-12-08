import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth";
import { Card, LinkButton, PageHeader } from "@/components/ui";
import { ImportForm } from "./import-form";

export const metadata: Metadata = { title: "Import / Export" };

export default async function ImportPage() {
  await requireAdmin();
  return (
    <>
      <PageHeader title="Import / Export" subtitle="Move data between this app and Excel." />
      <div className="grid gap-6 xl:grid-cols-[1fr_340px]">
        <Card className="p-5">
          <h2 className="text-[14px] font-semibold">Import from Excel</h2>
          <p className="mt-1 mb-4 text-sm text-muted">
            Upload your current sheet (.xlsx, .xlsm or .csv, up to 5 MB; macros are never run). Rows are matched by <b>Serial #</b>: existing assets are updated, new
            ones are added. Names and departments that don&apos;t exist yet are created. You&apos;ll see a preview before anything is saved.
          </p>
          <ImportForm />
        </Card>
        <div className="flex flex-col gap-6">
          <Card className="p-5">
            <h2 className="text-[14px] font-semibold">Expected columns</h2>
            <p className="mt-1 mb-3 text-sm text-muted">Same headers as your current sheet. Only Serial # and Model are required.</p>
            <ul className="mb-4 grid grid-cols-2 gap-1 text-sm">
              {["Name", "Department", "Asset Tag", "Computer Name", "Model *", "Serial # *", "Device", "Status", "Date Assigned", "Purchase Date", "Warranty End", "Notes"].map((c) => (
                <li key={c} className="rounded bg-surface-2 px-2 py-1 font-mono text-xs">
                  {c}
                </li>
              ))}
            </ul>
            <p className="mb-3 text-xs text-muted">Status values: Assigned, IT Spare, Loaned, Vanilla, In Repair, Retired.</p>
            <LinkButton href="/api/export?template=1" variant="secondary" prefetch={false}>
              Download template
            </LinkButton>
          </Card>
          <Card className="p-5">
            <h2 className="text-[14px] font-semibold">Export</h2>
            <p className="mt-1 mb-3 text-sm text-muted">Download all assets as Excel. To export a filtered list, use the button on the Assets page.</p>
            <LinkButton href="/api/export" prefetch={false}>
              Export all assets
            </LinkButton>
          </Card>
        </div>
      </div>
    </>
  );
}
