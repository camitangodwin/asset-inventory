import type { Metadata } from "next";
import { requireMember } from "@/lib/auth";
import { getModels, getPeopleOptions } from "@/lib/data";
import { PageHeader } from "@/components/ui";
import { AssetForm } from "../asset-form";
import { createAsset } from "../actions";

export const metadata: Metadata = { title: "Add asset" };

export default async function NewAssetPage() {
  await requireMember();
  const [people, models] = await Promise.all([getPeopleOptions(), getModels()]);
  return (
    <>
      <PageHeader title="Add asset" subtitle="New units usually start as Vanilla until they're imaged and assigned." />
      <AssetForm action={createAsset} people={people} models={models} />
    </>
  );
}
