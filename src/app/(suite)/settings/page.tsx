import { redirect } from "next/navigation";
import { currentActor } from "@/lib/server/session";
import { can } from "@/lib/permissions";
import { readCompanyAiSettings, toPublicSettings } from "@/lib/server/ai-settings";
import { collections as companies } from "@/lib/server/db";
import { PageHeader } from "@/components/page-header";
import { Card } from "@/components/ui/primitives";
import { AiKeyForm } from "./ai-key-form";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const actor = await currentActor();
  if (!actor) return null;
  if (!can(actor.role, "settings.manage")) redirect("/dashboard");

  const [settings, company] = await Promise.all([
    readCompanyAiSettings(actor.companyId).then(toPublicSettings),
    companies().then(async (c) => (await c.companies.findOne({ _id: actor.companyId }))?.name ?? "this company"),
  ]);

  return (
    <div className="animate-fade-up">
      <PageHeader
        eyebrow="Settings"
        title="Assistant key"
        description="Use your own OpenRouter key for this company. It is stored encrypted, never shown again, and only used for the assistant in this company."
      />
      <div className="max-w-2xl">
        <Card>
          <AiKeyForm initial={settings} company={company} />
        </Card>
      </div>
    </div>
  );
}
