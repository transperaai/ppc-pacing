"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ROLES, ROLE_LABELS, type Role } from "@/lib/auth/permissions";
import type { AppUser } from "@/server/deps";

async function send(url: string, method: string, body: unknown): Promise<string | null> {
  const res = await fetch(url, { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  if (res.ok) return null;
  const data = (await res.json().catch(() => ({}))) as { error?: string };
  return data.error ?? "That did not work. Try again.";
}

/** Minimal Team screen for ticket #1: invite, change role, deactivate. The full redesign is ticket #22. */
export function TeamTable({ users, meId }: { users: AppUser[]; meId: string }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);

  const act = async (url: string, method: string, body: unknown) => {
    setError(await send(url, method, body));
    router.refresh();
  };

  const active = users.filter((u) => u.active);
  const inactive = users.filter((u) => !u.active);

  return (
    <>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          await act("/api/team/invite", "POST", { email });
          setEmail("");
        }}
        style={{ display: "flex", gap: 8, marginBottom: 16 }}
      >
        <input type="email" required placeholder="Google email" value={email} onChange={(e) => setEmail(e.target.value)} />
        <button className="primary" type="submit">Invite as Viewer</button>
      </form>
      {error && <p className="error" role="alert">{error}</p>}
      <table>
        <thead>
          <tr><th>Person</th><th>Role</th><th /></tr>
        </thead>
        <tbody>
          {active.map((u) => (
            <tr key={u.id}>
              <td>
                {u.name ?? u.email}
                <div className="empty" style={{ fontSize: 13 }}>{u.email}{u.authUserId ? "" : " · invited, not signed in yet"}</div>
              </td>
              <td>
                <select
                  aria-label={`Role for ${u.email}`}
                  value={u.role}
                  onChange={(e) => act(`/api/team/${u.id}`, "PATCH", { role: e.target.value as Role })}
                >
                  {ROLES.map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
                </select>
              </td>
              <td>
                {u.id !== meId && (
                  <button type="button" onClick={() => act(`/api/team/${u.id}`, "PATCH", { active: false })}>Deactivate</button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {inactive.length > 0 && (
        <details style={{ marginTop: 16 }}>
          <summary>Deactivated ({inactive.length})</summary>
          <table>
            <tbody>
              {inactive.map((u) => (
                <tr key={u.id}>
                  <td>{u.name ?? u.email}</td>
                  <td>{ROLE_LABELS[u.role]}</td>
                  <td><button type="button" onClick={() => act(`/api/team/${u.id}`, "PATCH", { active: true })}>Reactivate</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      )}
    </>
  );
}
