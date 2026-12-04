import type { Metadata } from "next";
import { requireMember } from "@/lib/auth";
import { getDepartments } from "@/lib/data";
import { Card, PageHeader } from "@/components/ui";
import { PersonForm } from "../person-form";
import { createPerson } from "../actions";

export const metadata: Metadata = { title: "Add person" };

export default async function NewPersonPage() {
  await requireMember();
  const departments = await getDepartments();
  return (
    <>
      <PageHeader title="Add person" />
      <Card className="max-w-3xl p-5">
        <PersonForm action={createPerson} departments={departments} />
      </Card>
    </>
  );
}
