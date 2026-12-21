"use client";

import { useActionState, useTransition } from "react";
import { changePassword, createKey, deleteAccount, revokeKey, updateProfile } from "@/lib/server/settings-actions";
import type { ActionState } from "@/lib/server/validate";

const Msg = ({ s }: { s: ActionState }) => {
  const t = s.error ? Object.values(s.fields ?? {})[0] ?? s.error : s.message;
  return t ? <p role="status" className={`text-sm ${s.error ? "font-semibold text-danger" : "text-accent"}`}>{t}</p> : null;
};

export function ProfileForm({ name, bio, isPrivate }: { name: string; bio: string; isPrivate: boolean }) {
  const [s, action, pending] = useActionState<ActionState, FormData>(updateProfile, {});
  return (
    <form action={action} className="space-y-5">
      <div><label htmlFor="s-name" className="label">Name</label><input id="s-name" name="display_name" defaultValue={name} maxLength={40} required className="field" /></div>
      <div><label htmlFor="s-bio" className="label">Bio</label><textarea id="s-bio" name="bio" defaultValue={bio} maxLength={300} rows={3} className="area" /></div>
      <label className="flex items-center gap-2 font-semibold"><input type="checkbox" name="private" defaultChecked={isPrivate} className="size-4 accent-[var(--accent)]" /> Private profile: hide my profile, reviews and highlights from others</label>
      <div className="flex items-center gap-4"><button className="pill-ink" disabled={pending}>Save</button><Msg s={s} /></div>
    </form>
  );
}

export function PasswordForm() {
  const [s, action, pending] = useActionState<ActionState, FormData>(changePassword, {});
  return (
    <form action={action} className="space-y-5" key={s.message}>
      <div><label htmlFor="pw-cur" className="label">Current password</label><input id="pw-cur" name="current" type="password" autoComplete="current-password" required className="field" /></div>
      <div><label htmlFor="pw-new" className="label">New password (10 characters or more)</label><input id="pw-new" name="next" type="password" autoComplete="new-password" minLength={10} required className="field" /></div>
      <div className="flex items-center gap-4"><button className="pill-ink" disabled={pending}>Change password</button><Msg s={s} /></div>
    </form>
  );
}

export function KeyForm() {
  const [s, action, pending] = useActionState<ActionState, FormData>(createKey, {});
  return (
    <form action={action} className="space-y-3">
      <div className="flex gap-2">
        <label htmlFor="key-name" className="sr-only">Key name</label>
        <input id="key-name" name="name" required maxLength={40} placeholder="What it is for, e.g. desk display" className="field" />
        <button className="pill-ink shrink-0" disabled={pending}>Create key</button>
      </div>
      {s.ok && s.message ? (
        <div className="rounded-2xl bg-accent-soft p-4">
          <p className="text-sm font-bold">Copy this key now. It will not be shown again.</p>
          <code className="mt-2 block select-all break-all font-mono text-sm">{s.message}</code>
        </div>
      ) : (
        <Msg s={s} />
      )}
    </form>
  );
}

export function RevokeKey({ id }: { id: number }) {
  const [pending, start] = useTransition();
  return <button className="text-sm font-semibold text-ink-3 hover:text-danger" disabled={pending} onClick={() => start(async () => void (await revokeKey(id)))}>Revoke</button>;
}

export function DeleteAccountForm({ username }: { username: string }) {
  const [s, action, pending] = useActionState<ActionState, FormData>(deleteAccount, {});
  return (
    <form action={action} className="space-y-3">
      <label htmlFor="del" className="label">Type <span className="font-mono">{username}</span> to delete your account and everything in it</label>
      <div className="flex gap-2">
        <input id="del" name="confirm" autoComplete="off" required className="field" />
        <button className="pill shrink-0 bg-danger text-white hover:opacity-90" disabled={pending}>Delete forever</button>
      </div>
      <Msg s={s} />
    </form>
  );
}
