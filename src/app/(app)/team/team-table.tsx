"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Plus } from "lucide-react";
import { ROLES, ROLE_LABELS, type Role } from "@/lib/auth/permissions";
import type { AppUser } from "@/server/deps";
import { Avatar, Button, Card, Collapsible, Count, Dialog, DialogClose, Field, Input, Notice, Pill, SearchField, Select, SubText, Table, tableStyles, Toolbar, useToast } from "@/components/ui";
import styles from "./team.module.css";

async function send(url: string, method: string, body: unknown): Promise<string | null> {
  const res = await fetch(url, { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  if (res.ok) return null;
  const data = (await res.json().catch(() => ({}))) as { error?: string };
  return data.error ?? "That did not work. Try again.";
}

const display = (u: AppUser) => u.name ?? u.email;
const article = (r: Role) => (/^[AEIOU]/.test(ROLE_LABELS[r]) ? "an" : "a");

/** What each role can do, as the prototype's role cards say it. */
const ROLE_TEXT: Record<Role, string> = {
  viewer: "Sees everything except Settings, System health and Team.",
  editor: "Also changes budgets, clients, account mapping and KPI targets.",
  admin: "Everything, including Settings, Team and System health.",
};

/** Invite sits top right of the page, as in the prototype, and opens a small pop-up. */
export function InviteButton() {
  const router = useRouter();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <Dialog
      open={open}
      onOpenChange={(o) => { setOpen(o); setError(null); }}
      trigger={<Button variant="primary" icon={<Plus size={16} />}>Invite</Button>}
      title="Invite someone"
      description="They sign in with their Google account. Everyone starts as a Viewer; change their role on the list."
      footer={
        <>
          <DialogClose asChild><Button variant="ghost">Cancel</Button></DialogClose>
          <Button variant="primary" type="submit" form="invite-form" loading={busy}>Invite as Viewer</Button>
        </>
      }
    >
      <form
        id="invite-form"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          const failed = await send("/api/team/invite", "POST", { email });
          setBusy(false);
          setError(failed);
          if (failed) return;
          toast(`Invited ${email} as Viewer`);
          setEmail("");
          setOpen(false);
          router.refresh();
        }}
      >
        <Field label="Google email" error={error ?? undefined}>
          {(id, note) => <Input id={id} type="email" required autoFocus placeholder="name@aperitif.agency" value={email} aria-describedby={note} onChange={(e) => setEmail(e.target.value)} />}
        </Field>
      </form>
    </Dialog>
  );
}

/** Team (tickets #1 and #22): role cards, then one row per person with their role and Edit. */
export function TeamTable({ users, meId }: { users: AppUser[]; meId: string }) {
  const router = useRouter();
  const toast = useToast();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [role, setRole] = useState<Role | "">("");
  const [q, setQ] = useState("");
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
  const changeRole = (u: AppUser, r: Role) => {
    setPending((p) => ({ ...p, [u.id]: r }));
    return act(u.id, `/api/team/${u.id}`, "PATCH", { role: r }, `${display(u)} is now ${article(r)} ${ROLE_LABELS[r]}`);
  };
  const setActive = (u: AppUser, on: boolean) =>
    act(`${on ? "on" : "off"}-${u.id}`, `/api/team/${u.id}`, "PATCH", { active: on }, `${display(u)} ${on ? "reactivated" : "deactivated"}`);

  const needle = q.trim().toLowerCase();
  const match = (u: AppUser) => (!role || u.role === role) && (!needle || `${u.name ?? ""} ${u.email}`.toLowerCase().includes(needle));
  const active = users.filter((u) => u.active && match(u));
  const inactive = users.filter((u) => !u.active && match(u));
  const count = (r: Role) => users.filter((u) => u.active && u.role === r).length;

  const person = (u: AppUser) => (
    <div className={styles.person}>
      <Avatar name={display(u)} size={36} />
      <div className={styles.personText}>
        <span className={styles.personName}>
          {display(u)}
          {u.id === meId && <span className={styles.you}>(you)</span>}
          {!u.authUserId && u.active && <Pill status="neutral" dot={false}>Invited, not signed in yet</Pill>}
        </span>
        <SubText>{u.email}</SubText>
      </div>
    </div>
  );

  return (
    <div className={styles.stack}>
      <div className={styles.roles}>
        {ROLES.map((r) => (
          <button key={r} type="button" className={styles.roleCard} aria-pressed={role === r} onClick={() => setRole((cur) => (cur === r ? "" : r))}>
            <span className={styles.roleHead}>
              <span className={styles.roleName}>{ROLE_LABELS[r]}s</span>
              <span className={styles.roleCount}>{count(r)}</span>
            </span>
            <SubText>{ROLE_TEXT[r]}</SubText>
          </button>
        ))}
      </div>

      {error && <Notice tone="critical" role="alert">{error}</Notice>}

      <Card padded={false}>
        <Toolbar
          inset
          start={
            <>
              <Count>{active.length} active{role ? ` ${ROLE_LABELS[role].toLowerCase()}${active.length === 1 ? "" : "s"}` : ""}</Count>
              {role && <Button variant="ghost" size="sm" onClick={() => setRole("")}>Show everyone</Button>}
            </>
          }
          end={<SearchField placeholder="Search people" aria-label="Search people" value={q} onChange={(e) => setQ(e.target.value)} />}
        />
        <Table>
          <thead>
            <tr><th>Person</th><th style={{ width: 180 }}>Role</th><th className={tableStyles.actions}><span className="sr-only">Actions</span></th></tr>
          </thead>
          <tbody>
            {active.length === 0 && (
              <tr><td colSpan={3}><SubText>No one matches</SubText></td></tr>
            )}
            {active.map((u, i) => (
              <tr key={u.id} style={{ animationDelay: `${i * 40}ms` }}>
                <td>{person(u)}</td>
                <td>
                  <Select size="sm" aria-label={`Role for ${u.email}`} value={pending[u.id] ?? u.role} disabled={busy === u.id} onChange={(e) => void changeRole(u, e.target.value as Role)}>
                    {ROLES.map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
                  </Select>
                </td>
                <td className={tableStyles.actions}>
                  <EditPerson user={u} me={u.id === meId} busy={busy} onRole={changeRole} onActive={setActive} />
                </td>
              </tr>
            ))}
          </tbody>
        </Table>
        {inactive.length > 0 && (
          <Collapsible flush title="Deactivated" count={inactive.length} description="They can't sign in. Reactivate to give access back with the same role.">
            <Table>
              <tbody>
                {inactive.map((u) => (
                  <tr key={u.id}>
                    <td>{person(u)}</td>
                    <td style={{ width: 180 }}><SubText>{ROLE_LABELS[u.role]}</SubText></td>
                    <td className={tableStyles.actions}>
                      <EditPerson user={u} me={false} busy={busy} onRole={changeRole} onActive={setActive} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </Collapsible>
        )}
      </Card>
    </div>
  );
}

/** The prototype's per-person pop-up: role, then Deactivate or Reactivate at the foot. */
function EditPerson({ user: u, me, busy, onRole, onActive }: {
  user: AppUser;
  me: boolean;
  busy: string | null;
  onRole: (u: AppUser, r: Role) => Promise<boolean>;
  onActive: (u: AppUser, on: boolean) => Promise<boolean>;
}) {
  const [open, setOpen] = useState(false);
  const [role, setRole] = useState<Role>(u.role);
  useEffect(() => setRole(u.role), [u.role, open]);
  const changed = role !== u.role;
  return (
    <Dialog
      open={open}
      onOpenChange={setOpen}
      trigger={<Button size="sm">{u.active ? "Edit" : "View"}</Button>}
      title={display(u)}
      description={u.email}
      footer={
        u.active ? (
          <>
            <SubText className={styles.summary}>{changed ? `Changing role to ${ROLE_LABELS[role]}` : "No changes yet"}</SubText>
            <DialogClose asChild><Button variant="ghost">Cancel</Button></DialogClose>
            <Button variant="primary" disabled={!changed} loading={busy === u.id} onClick={async () => { if (await onRole(u, role)) setOpen(false); }}>Save</Button>
          </>
        ) : (
          <DialogClose asChild><Button variant="primary">Close</Button></DialogClose>
        )
      }
    >
      <fieldset className={styles.roleList} disabled={!u.active}>
        <legend className={styles.legend}>Role</legend>
        {ROLES.map((r) => (
          <label key={r} className={styles.roleOption} data-on={role === r || undefined}>
            <input type="radio" name={`role-${u.id}`} value={r} checked={role === r} onChange={() => setRole(r)} />
            <span>
              <span className={styles.roleName}>{ROLE_LABELS[r]}</span>
              <SubText>{ROLE_TEXT[r]}</SubText>
            </span>
          </label>
        ))}
      </fieldset>
      {!me && (
        <div className={styles.danger}>
          <div>
            <div className={styles.roleName}>{u.active ? "Deactivate" : "Deactivated"}</div>
            <SubText>{u.active ? "Signs them out at once. Their history is kept." : "They can't sign in. Reactivate to restore access with their old role."}</SubText>
          </div>
          {u.active ? (
            <Button variant="danger" size="sm" loading={busy === `off-${u.id}`} onClick={async () => { if (await onActive(u, false)) setOpen(false); }}>Deactivate</Button>
          ) : (
            <Button size="sm" loading={busy === `on-${u.id}`} onClick={async () => { if (await onActive(u, true)) setOpen(false); }}>Reactivate</Button>
          )}
        </div>
      )}
    </Dialog>
  );
}
