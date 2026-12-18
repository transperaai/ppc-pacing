import { PageSkeleton } from "@/components/ui";

/** A client's page outline (header, four tiles, tabs) the moment it is opened, while its figures load (speed, 17 Dec). */
export default function Loading() {
  return <PageSkeleton variant="client" />;
}
