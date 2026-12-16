import { LinkTabs, PageHeader, TabCount } from "@/components/ui";

/**
 * The top of Clients & accounts, as in the prototype: the title, then the Clients and Ad
 * accounts tabs. Ad accounts shows how many accounts are waiting to be linked.
 */
export function ClientsHead({ tab, clients, toLink, testMode, actions }: { tab: "clients" | "accounts"; clients: number; toLink: number; testMode: boolean; actions?: React.ReactNode }) {
  return (
    <>
      <PageHeader
        title="Clients & accounts"
        description={`Who looks after each client, and which ad accounts belong to them. Every client comes from HubSpot.${testMode ? " Test mode: from the fake HubSpot portal and Windsor." : ""}`}
        actions={actions}
      />
      <LinkTabs
        label="Clients and accounts"
        tabs={[
          { href: "/clients", label: <>Clients <TabCount>{clients}</TabCount></>, current: tab === "clients" },
          { href: "/clients/accounts", label: <>Ad accounts {toLink > 0 && <TabCount tone="warn">{toLink} to link</TabCount>}</>, current: tab === "accounts" },
        ]}
      />
    </>
  );
}
