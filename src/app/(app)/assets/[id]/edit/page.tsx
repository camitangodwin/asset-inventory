import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireMember } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getModels, getPeopleOptions } from "@/lib/data";
import { ASSET_SELECT, type AssetRow } from "@/lib/asset-filters";
import { PageHeader } from "@/components/ui";
import { AssetForm } from "../../asset-form";
import { updateAsset } from "../../actions";

export const metadata: Metadata = { title: "Edit asset" };

const UUID = /^[0-9a-f-]{36}$/i;

export default async function EditAssetPage({ params }: PageProps<"/assets/[id]/edit">) {
  await requireMember();
  const { id } = await params;
  if (!UUID.test(id)) notFound();

  const supabase = await createClient();
  const [{ data }, people, models] = await Promise.all([
    supabase.from("assets").select(ASSET_SELECT).eq("id", id).maybeSingle(),
    getPeopleOptions(),
    getModels(),
  ]);
  if (!data) notFound();
  const asset = data as unknown as AssetRow;

  return (
    <>
      <PageHeader title={`Edit ${asset.asset_tag ?? asset.serial_number}`} subtitle={asset.model} />
      <AssetForm action={updateAsset} people={people} models={models} asset={asset} />
    </>
  );
}
