import { type NextRequest, NextResponse } from "next/server";
import { memberOrNull } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { fetchAll, findPeopleIds } from "@/lib/data";
import { applyAssetFilters, assetSelectFor, parseAssetFilters, type AssetRow } from "@/lib/asset-filters";
import { STATUS_LABEL } from "@/lib/constants";
import { buildWorkbook, safeCell, type ExportRow } from "@/lib/spreadsheet";
import { audit } from "@/lib/audit";

const asDate = (v: string | null) => (v ? new Date(`${v}T00:00:00Z`) : null);

export async function GET(request: NextRequest) {
  const member = await memberOrNull();
  if (!member) return NextResponse.json({ error: "Not signed in" }, { status: 401 });

  const sp = Object.fromEntries(request.nextUrl.searchParams.entries());
  let rows: ExportRow[] = [];

  if (sp.template !== "1") {
    const filters = parseAssetFilters(sp);
    const supabase = await createClient();
    const assets = await fetchAll<AssetRow>(async (from, to) => {
      const { qb: q } = await applyAssetFilters(supabase.from("assets").select(assetSelectFor(filters)), filters, findPeopleIds);
      return q.order("model").order("asset_tag").range(from, to);
    });
    rows = assets.map((a) => ({
      name: safeCell(a.person?.full_name ?? null),
      department: safeCell(a.person?.department?.name ?? null),
      asset_tag: safeCell(a.asset_tag),
      computer_name: safeCell(a.computer_name),
      model: safeCell(a.model),
      serial_number: safeCell(a.serial_number),
      device_type: a.device_type,
      status: STATUS_LABEL[a.status],
      date_assigned: asDate(a.date_assigned),
      purchase_date: asDate(a.purchase_date),
      warranty_end: asDate(a.warranty_end),
      notes: safeCell(a.notes),
    }));
    const used = Object.entries(sp).filter(([k, v]) => k !== "page" && v);
    await audit(member, {
      action: "asset.export",
      entityType: "asset",
      summary: `Exported ${rows.length} asset${rows.length === 1 ? "" : "s"} to Excel${used.length ? " (filtered)" : ""}`,
      changes: used.length ? { filters: Object.fromEntries(used.map(([k, v]) => [k, String(v).slice(0, 100)])) } : null,
    });
  }

  const buffer = await buildWorkbook(rows);
  const stamp = new Date().toISOString().slice(0, 10);
  const filename = sp.template === "1" ? "asset-import-template.xlsx" : `assets-${stamp}.xlsx`;
  return new NextResponse(buffer as ArrayBuffer, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}
