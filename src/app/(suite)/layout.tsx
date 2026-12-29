import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { Shell } from "@/components/shell";

export default async function SuiteLayout({ children }: { children: React.ReactNode }) {
  const session = await auth();
  if (!session?.user) redirect("/login");

  return (
    <Shell
      user={{
        name: session.user.name,
        email: session.user.email,
        role: session.user.role,
        companyName: session.user.companyName,
      }}
    >
      {children}
    </Shell>
  );
}
