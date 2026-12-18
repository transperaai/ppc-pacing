"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import Link from "next/link";
import { CircleHelp, Plus } from "lucide-react";
import { ROLES, ROLE_LABELS, type Role } from "@/lib/auth/permissions";
import type { AppUser } from "@/server/deps";
import { Avatar, Button, Card, Collapsible, Count, Dialog, DialogClose, DialogSection, Field, Input, Notice, Pill, SearchField, Select, SubText, Switch, Table, tableStyles, Toolbar, Tooltip, useToast } from "@/components/ui";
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
  editor: "Also changes budgets, clients, account mapping, KPI targets and a client's own settings. Sees Settings.",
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

type ClientRef = { id: string; name: string };
type Patch = Partial<Pick<AppUser, "role" | "isAccountManager" | "isEscalationContact" | "slackUserId" | "active">>;

const ESCALATION_HELP = "Tagged in Slack when a big budget change from HubSpot isn't confirmed in time.";
const AM_HELP = "Shows in the AM filters and gets their own AM thread under the 9:00 Slack summary.";

/** What changed, in words, for the toast and the pop-up's footer. */
function describePatch(u: AppUser, p: Patch): string[] {
  const out: string[] = [];
  if (p.role !== undefined && p.role !== u.role) out.push(`role to ${ROLE_LABELS[p.role]}`);
  if (p.slackUserId !== undefined && (p.slackUserId ?? "") !== (u.slackUserId ?? "")) out.push(p.slackUserId ? "Slack user linked" : "Slack user removed");
  if (p.isAccountManager !== undefined && p.isAccountManager !== u.isAccountManager) out.push(p.isAccountManager ? "now an account manager" : "no longer an account manager");
  if (p.isEscalationContact !== undefined && p.isEscalationContact !== u.isEscalationContact) out.push(p.isEscalationContact ? "now an escalation contact" : "no longer an escalation contact");
  return out;
}

/**
 * Team (tickets #1 and #22, F-23): role cards that filter the list, then one row per person with
 * their role, clients, Account manager and Escalation switches (they apply straight away) and Edit.
 */
export function TeamTable({ users, meId, clients }: { users: AppUser[]; meId: string; clients: Record<string, ClientRef[]> }) {
  const router = useRouter();
  const toast = useToast();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [role, setRole] = useState<Role | "">("");
  const [q, setQ] = useState("");
  const [pending, setPending] = useState<Record<string, Patch>>({});
  // A change made in the list shows straight away; the saved list replaces it once it arrives.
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
  const save = (u: AppUser, patch: Patch) => {
    const words = describePatch(u, patch);
    if (!words.length) return Promise.resolve(true);
    setPending((p) => ({ ...p, [u.id]: { ...p[u.id], ...patch } }));
    return act(u.id, `/api/team/${u.id}`, "PATCH", patch, `${display(u)}: ${words.join(", ")}`);
  };
  // Speed (17 Dec): once the server confirms, the person moves list at once instead of after the page is read again.
  const setActive = async (u: AppUser, on: boolean) => {
    const ok = await act(`${on ? "on" : "off"}-${u.id}`, `/api/team/${u.id}`, "PATCH", { active: on }, `${display(u)} ${on ? "reactivated" : "deactivated"}`);
    if (ok) setPending((p) => ({ ...p, [u.id]: { ...p[u.id], active: on } }));
    return ok;
  };

  const needle = q.trim().toLowerCase();
  const match = (u: AppUser) => (!role || u.role === role) && (!needle || `${u.name ?? ""} ${u.email} ${u.slackUserId ?? ""}`.toLowerCase().includes(needle));
  const view = (u: AppUser): AppUser => ({ ...u, ...pending[u.id] });
  const shown = users.map(view);
  const active = shown.filter((u) => u.active && match(u));
  const inactive = shown.filter((u) => !u.active && match(u));
  const count = (r: Role) => shown.filter((u) => u.active && u.role === r).length;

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
        {u.slackUserId && <SubText>Slack {u.slackUserId}</SubText>}
      </div>
    </div>
  );
  const clientCell = (u: AppUser) => {
    const n = (clients[u.id] ?? []).length;
    return (
      <>
        {n ? <strong className={styles.num}>{n}</strong> : <SubText className={styles.inline}>0</SubText>}
        <span className={styles.switchLabel}> {n === 1 ? "client" : "clients"}</span>
      </>
    );
  };
  const help = (text: string, label: string) => (
    <Tooltip content={text}>
      <button type="button" className={styles.help} aria-label={label}><CircleHelp size={13} aria-hidden="true" /></button>
    </Tooltip>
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
                <Table className={styles.table}>
          <thead>
            <tr>
              <th>Person</th>
              <th style={{ width: 150 }}>Role</th>
              <th style={{ width: 90 }}>Clients</th>
              <th style={{ width: 150 }}>Account manager {help(AM_HELP, "What Account manager means")}</th>
              <th style={{ width: 130 }}>Escalation {help(ESCALATION_HELP, "What Escalation means")}</th>
              <th className={tableStyles.actions}><span className="sr-only">Actions</span></th>
            </tr>
          </thead>
          <tbody>
            {active.length === 0 && (
              <tr><td colSpan={6}><SubText>No one matches</SubText></td></tr>
            )}
            {active.map((u, i) => {
              const original = users.find((x) => x.id === u.id)!;
              return (
                <tr key={u.id} style={{ animationDelay: `${i * 40}ms` }}>
                  <td>{person(u)}</td>
                  <td>
                    <Select size="sm" aria-label={`Role for ${u.email}`} value={u.role} disabled={busy === u.id || u.id === meId} title={u.id === meId ? "You can't change your own role" : undefined} onChange={(e) => void save(original, { role: e.target.value as Role })}>
                      {ROLES.map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
                    </Select>
                  </td>
                  <td>{clientCell(u)}</td>
                  <td>
                    <Switch checked={u.isAccountManager} disabled={busy === u.id} label={<span className={styles.switchLabel} aria-label={`${display(u)} is an account manager`}>Account manager</span>} onCheckedChange={(v) => void save(original, { isAccountManager: v })} />
                  </td>
                  <td>
                    <Switch checked={u.isEscalationContact} disabled={busy === u.id} label={<span className={styles.switchLabel} aria-label={`${display(u)} is an escalation contact`}>Escalation contact</span>} onCheckedChange={(v) => void save(original, { isEscalationContact: v })} />
                  </td>
                  <td className={tableStyles.actions}>
                    <EditPerson user={original} me={u.id === meId} busy={busy} clients={clients[u.id] ?? []} onSave={save} onActive={setActive} />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </Table>
        {inactive.length > 0 && (
          <Collapsible flush title="Deactivated" count={inactive.length} description="They can't sign in. Reactivate to give access back with the same role.">
                        <Table className={styles.table}>
              <tbody>
                {inactive.map((u) => (
                  <tr key={u.id}>
                    <td>{person(u)}</td>
                    <td style={{ width: 150 }}><SubText>{ROLE_LABELS[u.role]}</SubText></td>
                    <td style={{ width: 90 }}>{clientCell(u)}</td>
                    <td style={{ width: 150 }}><SubText>{u.isAccountManager ? "Account manager" : ""}</SubText></td>
                    <td style={{ width: 130 }}><SubText>{u.isEscalationContact ? "Escalation" : ""}</SubText></td>
                    <td className={tableStyles.actions}>
                      <EditPerson user={u} me={false} busy={busy} clients={clients[u.id] ?? []} onSave={save} onActive={setActive} />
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

/** The prototype's per-person pop-up: role, Slack user, both switches, their clients, then Deactivate or Reactivate at the foot. */
function EditPerson({ user: u, me, busy, clients, onSave, onActive }: {
  user: AppUser;
  me: boolean;
  busy: string | null;
  clients: ClientRef[];
  onSave: (u: AppUser, p: Patch) => Promise<boolean>;
  onActive: (u: AppUser, on: boolean) => Promise<boolean>;
}) {
  const [open, setOpen] = useState(false);
  const [role, setRole] = useState<Role>(u.role);
  const [slack, setSlack] = useState(u.slackUserId ?? "");
  const [am, setAm] = useState(u.isAccountManager);
  const [esc, setEsc] = useState(u.isEscalationContact);
  const [slackError, setSlackError] = useState<string | null>(null);
  useEffect(() => {
    setRole(u.role);
    setSlack(u.slackUserId ?? "");
    setAm(u.isAccountManager);
    setEsc(u.isEscalationContact);
    setSlackError(null);
  }, [u.role, u.slackUserId, u.isAccountManager, u.isEscalationContact, open]);
  const patch: Patch = { role, slackUserId: slack.trim() || null, isAccountManager: am, isEscalationContact: esc };
  const changes = describePatch(u, patch);
  const ro = !u.active;
  return (
    <Dialog
      open={open}
      onOpenChange={setOpen}
      trigger={<Button size="sm">{u.active ? "Edit" : "View"}</Button>}
      size="lg"
      title={display(u)}
      description={u.email}
      footerStart={u.active ? (changes.length ? `Changing ${changes.join(", ")}` : "No changes yet") : undefined}
      footer={
        u.active ? (
          <>
            <DialogClose asChild><Button variant="ghost">Cancel</Button></DialogClose>
            <Button
              variant="primary"
              disabled={!changes.length}
              loading={busy === u.id}
              onClick={async () => {
                const id = slack.trim();
                if (id && !/^[UW][A-Z0-9]{6,}$/.test(id)) return setSlackError("Paste their Slack member ID, like U04ABC12DEF.");
                if (await onSave(u, patch)) setOpen(false);
              }}
            >
              Save
            </Button>
          </>
        ) : (
          <DialogClose asChild><Button variant="primary">Close</Button></DialogClose>
        )
      }
    >
      <DialogSection title="Role" description={me ? "You can't change your own role." : "What they can see and change."}>
        <fieldset className={styles.roleList} disabled={ro || me}>
          <legend className={styles.srOnly}>Role</legend>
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
      </DialogSection>
      <DialogSection title="Slack" description="How the 9:00 summary and escalations reach them.">
        <div className={styles.form}>
          <Field label="Slack member ID" hint="In Slack: their profile → ⋮ → Copy member ID. Used to tag them." error={slackError ?? undefined}>
            {(id, note) => <Input id={id} aria-describedby={note} value={slack} disabled={ro} placeholder="U04ABC12DEF" onChange={(e) => { setSlack(e.target.value.toUpperCase()); setSlackError(null); }} />}
          </Field>
          <div className={styles.toggles}>
            <div className={styles.toggleRow}>
              <div>
                <div className={styles.roleName}>Account manager</div>
                <SubText>{AM_HELP}</SubText>
              </div>
              <Switch checked={am} disabled={ro} onCheckedChange={setAm} label={<span className={styles.srOnly}>Account manager</span>} />
            </div>
            <div className={styles.toggleRow}>
              <div>
                <div className={styles.roleName}>Escalation contact</div>
                <SubText>{ESCALATION_HELP}</SubText>
              </div>
              <Switch checked={esc} disabled={ro} onCheckedChange={setEsc} label={<span className={styles.srOnly}>Escalation contact</span>} />
            </div>
          </div>
        </div>
      </DialogSection>
      <DialogSection title="Clients" description="From each client's account manager in HubSpot.">
        {clients.length ? (
          <ul className={styles.clientList}>
            {clients.map((c) => <li key={c.id}><Link href={`/clients/${c.id}`}>{c.name}</Link></li>)}
          </ul>
        ) : (
          <SubText>None yet.</SubText>
        )}
      </DialogSection>
      {!me && (
        <DialogSection title="Access" description={u.active ? "Signs them out at once. Their history is kept." : "They can't sign in. Reactivate to restore access with their old role."}>
          {u.active ? (
            <Button variant="danger" size="sm" loading={busy === `off-${u.id}`} onClick={async () => { if (await onActive(u, false)) setOpen(false); }}>Deactivate</Button>
          ) : (
            <Button size="sm" loading={busy === `on-${u.id}`} onClick={async () => { if (await onActive(u, true)) setOpen(false); }}>Reactivate</Button>
          )}
        </DialogSection>
      )}
    </Dialog>
  );
}
