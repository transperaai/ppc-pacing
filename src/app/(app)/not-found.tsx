import Link from "next/link";
import { SearchX } from "lucide-react";
import { buttonClass, Card, EmptyState } from "@/components/ui";

/** Shown inside the app shell for a page that doesn't exist or that this role can't see. */
export default function NotFound() {
  return (
    <Card>
      <EmptyState icon={<SearchX size={22} />} title="This page isn't here" action={<Link href="/" className={buttonClass("secondary")}>Back to the board</Link>}>
        It may have moved, or your role doesn't include it.
      </EmptyState>
    </Card>
  );
}
