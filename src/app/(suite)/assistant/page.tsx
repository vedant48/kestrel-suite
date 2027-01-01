import { currentActor } from "@/lib/server/session";
import { collections } from "@/lib/server/db";
import { PageHeader } from "@/components/page-header";
import { AssistantChat } from "./chat";

export const dynamic = "force-dynamic";

export default async function AssistantPage() {
  const actor = await currentActor();
  if (!actor) return null;

  const { assistantUsage } = await collections();
  const [usage] = await assistantUsage
    .aggregate([
      { $match: { companyId: actor.companyId } },
      {
        $group: {
          _id: null,
          requests: { $sum: 1 },
          tokens: { $sum: "$totalTokens" },
          lastAt: { $max: "$createdAt" },
        },
      },
    ])
    .toArray();

  return (
    <div className="animate-fade-up">
      <PageHeader
        eyebrow="Kestrel assistant"
        title="Ask your own data"
        description={
          usage
            ? `${usage.requests} questions so far, ${usage.tokens} tokens logged.`
            : undefined
        }
      />
      <AssistantChat name={actor.name} />
    </div>
  );
}
