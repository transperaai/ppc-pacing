import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui";
import { designKitAvailable } from "@/lib/design-kit";
import { pageUser } from "@/server/page-access";
import { DesignKit } from "./design-kit";

export const metadata = { title: "Design kit · Pacing" };

/** Build and QA reference for the design system. Previews and local dev only, Admins only (never in production). */
export default async function DesignKitPage() {
  const user = await pageUser();
  if (!designKitAvailable(process.env.VERCEL_ENV, user.role)) notFound();
  return (
    <>
      <PageHeader
        eyebrow="Build reference · preview only"
        title="Design kit"
        description="Every token and component the app is built from. Switch theme from your avatar menu to check dark mode. Docs: docs/design-system.md."
      />
      <DesignKit />
    </>
  );
}
