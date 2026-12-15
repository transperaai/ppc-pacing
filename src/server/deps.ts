import type { Role } from "@/lib/auth/permissions";

/** A person in the Team list (F-23). Invited people have no authUserId until they first sign in. */
export type AppUser = {
  id: string;
  email: string;
  name: string | null;
  role: Role;
  active: boolean;
  authUserId: string | null;
  isAccountManager: boolean;
  isEscalationContact: boolean;
  slackUserId: string | null;
  invitedBy: string | null;
  createdAt: string;
};

export type NewAppUser = Pick<AppUser, "email" | "role"> & Partial<Pick<AppUser, "name" | "authUserId" | "invitedBy">>;

export type UserPatch = Partial<
  Pick<AppUser, "role" | "active" | "name" | "authUserId" | "isAccountManager" | "isEscalationContact" | "slackUserId">
>;

export type SignInEvent = "sign_in" | "sign_out" | "refused" | "forced_sign_out";

export type SignInLogEntry = {
  userId: string | null;
  email: string;
  event: SignInEvent;
  reason?: string;
  by?: string | null;
};

export interface UserStore {
  findById(id: string): Promise<AppUser | null>;
  findByEmail(email: string): Promise<AppUser | null>;
  findByAuthUserId(authUserId: string): Promise<AppUser | null>;
  list(): Promise<AppUser[]>;
  insert(user: NewAppUser): Promise<AppUser>;
  update(id: string, patch: UserPatch): Promise<AppUser>;
  countActiveAdmins(): Promise<number>;
}

export interface SignInLog {
  write(entry: SignInLogEntry): Promise<void>;
}

/** Supabase Auth admin actions the app needs. */
export interface AuthAdmin {
  /** End every session of this auth user now and stop them refreshing. */
  revokeSessions(authUserId: string): Promise<void>;
  /** Let a reactivated user sign in again. */
  restoreAccess(authUserId: string): Promise<void>;
  /** Remove the Supabase auth user made by a refused sign-in, so nothing of theirs is kept. */
  discardAuthUser(authUserId: string): Promise<void>;
}

export interface Settings {
  allowedDomains(): Promise<string[]>;
}

/** Everything a server handler touches outside itself. Real ones in supabase-deps.ts. */
export type Deps = {
  currentAuthUser(): Promise<{ id: string; email: string } | null>;
  users: UserStore;
  signInLog: SignInLog;
  authAdmin: AuthAdmin;
  settings: Settings;
};
