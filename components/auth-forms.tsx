"use client";

import { useActionState } from "react";
import { login, signup } from "@/lib/server/auth-actions";
import type { ActionState } from "@/lib/server/validate";

function Field({ id, label, error, ...rest }: { id: string; label: string; error?: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div>
      <label htmlFor={id} className="label">{label}</label>
      <input id={id} name={id} aria-invalid={!!error} aria-describedby={error ? `${id}-err` : undefined} className="field aria-[invalid=true]:border-danger" {...rest} />
      {error && <p id={`${id}-err`} className="mt-1.5 text-sm font-semibold text-danger">{error}</p>}
    </div>
  );
}

export function LoginForm({ next }: { next: string }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(login, {});
  return (
    <form action={action} className="space-y-5">
      <input type="hidden" name="next" value={next} />
      <Field id="id" label="Username or email" autoComplete="username" required maxLength={200} />
      <Field id="password" label="Password" type="password" autoComplete="current-password" required maxLength={200} />
      {state.error && <p role="alert" className="font-semibold text-danger">{state.error}</p>}
      <button className="pill-primary w-full" disabled={pending}>{pending ? "Signing in…" : "Sign in"}</button>
    </form>
  );
}

export function SignupForm({ next, fromDemo }: { next: string; fromDemo: boolean }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(signup, {});
  const f = state.fields ?? {};
  return (
    <form action={action} className="space-y-5" noValidate>
      <input type="hidden" name="next" value={next} />
      <Field id="display_name" label="Your name" autoComplete="name" required maxLength={40} error={f.display_name} />
      <Field id="username" label="Username" autoComplete="username" required minLength={3} maxLength={24} pattern="[A-Za-z0-9_]+" error={f.username} />
      <Field id="email" label="Email" type="email" autoComplete="email" required maxLength={200} error={f.email} />
      <Field id="password" label="Password (10 characters or more)" type="password" autoComplete="new-password" required minLength={10} maxLength={200} error={f.password} />
      {fromDemo && (
        <label className="flex items-center gap-2 font-semibold">
          <input type="checkbox" name="keep_demo" defaultChecked className="size-4 accent-[var(--accent)]" /> Keep the books from my demo library
        </label>
      )}
      {state.error && !Object.keys(f).length && <p role="alert" className="font-semibold text-danger">{state.error}</p>}
      <button className="pill-primary w-full" disabled={pending}>{pending ? "Creating account…" : "Create account"}</button>
    </form>
  );
}
