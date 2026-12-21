"use client";
import { useActionState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createShelf, deleteShelf } from "@/lib/server/actions";
import type { ActionState } from "@/lib/server/validate";

export function ShelfForm() {
  const [state, action, pending] = useActionState<ActionState, FormData>(createShelf, {});
  return (
    <form action={action} className="mt-3 flex gap-2" key={state.message}>
      <label htmlFor="shelf-name" className="sr-only">New shelf</label>
      <input id="shelf-name" name="name" required maxLength={40} placeholder="New shelf" className="field min-h-9 px-3 text-sm" />
      <button className="chip border-line text-ink" disabled={pending}>Add</button>
      {state.error && <p className="text-sm text-danger">{state.fields?.name ?? state.error}</p>}
    </form>
  );
}

export function ShelfDelete({ id, name }: { id: number; name: string }) {
  const [pending, start] = useTransition();
  const router = useRouter();
  return (
    <button
      className="pill-quiet text-danger"
      disabled={pending}
      onClick={() => {
        if (!confirm(`Delete the shelf "${name}"? The books stay in your library.`)) return;
        start(async () => {
          await deleteShelf(id);
          router.push("/library");
        });
      }}
    >
      Delete this shelf
    </button>
  );
}
