import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { currentActor } from "@/lib/server/session";
import { can } from "@/lib/permissions";
import { PageHeader } from "@/components/page-header";
import { CustomerForm } from "./customer-form";

export const dynamic = "force-dynamic";

export default async function NewCustomerPage() {
  const actor = await currentActor();
  if (!actor) return null;
  if (!can(actor.role, "customers.manage")) redirect("/customers");

  return (
    <div className="animate-fade-up">
      <Link href="/customers" className="mb-4 inline-flex items-center gap-1.5 text-xs text-dim hover:text-mist">
        <ArrowLeft className="h-3.5 w-3.5" /> Back to customers
      </Link>

      <PageHeader eyebrow="Kestrel Orders" title="New customer" />

      <CustomerForm />
    </div>
  );
}
