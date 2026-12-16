"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { UserPlus } from "lucide-react";
import { ROLES, ROLE_LABELS, type Role } from "@/lib/auth/permissions";
import type { AppUser } from "@/server/deps";
import { Avatar, Button, Card, Field, Input, Notice, Pill, Select, SubText, Table, tableStyles, useToast } from "@/components/ui";
import styles from "./team.module.css";

async function send(url: string, method: string, body: unknown): Promise<string | null> {
  const res = await fetch(url, { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  if (res.ok) return null;
  const data = (await res.json().catch(() => ({}))) as { error?: string };
  return data.error ?? "That did not work. Try again.";
}

const display = (u: AppUser) => u.name ?? u.email;

/** Team screen for ticket #1 (invite, change role, deactivate) in the design system. The full redesign is ticket #22. */
export function TeamTable({ users, meId }: { users: AppUser[]; meId: string }) {
  const router = useRouter();
  const toast = useToast();
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [showInactive, setShowInactive] = useState(false);
  const [pending, setPending] = useState<Record<string, Role>>({});
  // A role picked in the list shows straight away; the saved list replaces it once it arrives.
  useEffect(() => setPending({}), [users]);

  const act = async (key: string, url: string, method: string, body: unknown, done: string) => {
    setBusy(key);
    const failed = await send(url, method, body);
    setError(failed);
    if (!failed) toast(done);
    router.refresh();
    setBusy(null);
    if (failed) setPending({});
    return !failed;
  };

  const active = users.filter((u) => u.active);
  const inactive = users.filter((u) => !u.active);

  return (
    <div className={styles.stack}>
      <Card title="Invite someone" description="They sign in with their Google account. Everyone starts as a Viewer; change their role below.">
        <form
          className={styles.invite}
          onSubmit={async (e) => {
            e.preventDefault();
            if (await act("invite", "/api/team/invite", "POST", { email }, `Invited ${email} as Viewer`)) setEmail("");
          }}
        >
          <Field label="Google email" className={styles.inviteField}>
            {(id) => <Input id={id} type="email" required placeholder="name@aperitif.agency" value={email} onChange={(e) => setEmail(e.target.value)} />}
          </Field>
          <Button variant="primary" type="submit" icon={<UserPlus size={16} />} loading={busy === "invite"}>Invite as Viewer</Button>
        </form>
      </Card>

      {error && <Notice tone="critical" role="alert">{error}</Notice>}

      <Card padded={false} title="People" description={`${active.length} with access`}>
        <Table>
          <thead>
            <tr><th>Person</th><th style={{ width: 180 }}>Role</th><th className={tableStyles.actions}><span className="sr-only">Actions</span></th></tr>
          </thead>
          <tbody>
            {active.map((u, i) => (
              <tr key={u.id} style={{ animationDelay: `${i * 40}ms` }}>
                <td>
                  <div className={styles.person}>
                    <Avatar name={display(u)} size={36} />
                    <div className={styles.personText}>
                      <span className={styles.personName}>
                        {display(u)}
                        {u.id === meId && <Pill status="brand" dot={false}>You</Pill>}
                        {!u.authUserId && <Pill status="neutral" dot={false}>Invited, not signed in yet</Pill>}
                      </span>
                      <SubText>{u.email}</SubText>
                    </div>
                  </div>
                </td>
                <td>
                  <Select
                    size="sm"
                    aria-label={`Role for ${u.email}`}
                    value={pending[u.id] ?? u.role}
                    disabled={busy === u.id}
                    onChange={(e) => {
                      const role = e.target.value as Role;
                      setPending((p) => ({ ...p, [u.id]: role }));
                      void act(u.id, `/api/team/${u.id}`, "PATCH", { role }, `${display(u)} is now ${/^[AEIOU]/.test(ROLE_LABELS[role]) ? "an" : "a"} ${ROLE_LABELS[role]}`);
                    }}
                  >
                    {ROLES.map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
                  </Select>
                </td>
                <td className={tableStyles.actions}>
                  {u.id !== meId && (
                    <Button variant="danger-ghost" size="sm" loading={busy === `off-${u.id}`} onClick={() => act(`off-${u.id}`, `/api/team/${u.id}`, "PATCH", { active: false }, `${display(u)} deactivated`)}>
                      Deactivate
                    </Button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </Table>
      </Card>

      {inactive.length > 0 && (
        <Card
          padded={false}
          title="Deactivated"
          description="They can't sign in. Reactivate to give access back with the same role."
          actions={<Button variant="ghost" size="sm" aria-expanded={showInactive} onClick={() => setShowInactive((v) => !v)}>{showInactive ? "Hide" : `Show ${inactive.length}`}</Button>}
        >
          {showInactive ? (
            <Table>
              <tbody>
                {inactive.map((u) => (
                  <tr key={u.id}>
                    <td>
                      <div className={styles.person}>
                        <Avatar name={display(u)} size={36} />
                        <div className={styles.personText}>
                          <span className={styles.personName}>{display(u)}</span>
                          <SubText>{u.email} · {ROLE_LABELS[u.role]}</SubText>
                        </div>
                      </div>
                    </td>
                    <td className={tableStyles.actions}>
                      <Button size="sm" loading={busy === `on-${u.id}`} onClick={() => act(`on-${u.id}`, `/api/team/${u.id}`, "PATCH", { active: true }, `${display(u)} reactivated`)}>Reactivate</Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </Table>
          ) : <div style={{ height: 8 }} />}
        </Card>
      )}
    </div>
  );
}
