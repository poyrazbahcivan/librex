"use client";
import { useActionState } from "react";
import { setGoal } from "@/lib/server/actions";
import type { ActionState } from "@/lib/server/validate";

export function GoalForm({ year, goal }: { year: number; goal?: { kind: "books" | "pages"; target: number } }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(setGoal, {});
  return (
    <form action={action} className="mt-3 flex flex-wrap items-end gap-2">
      <input type="hidden" name="year" value={year} />
      <div>
        <label htmlFor="goal-target" className="label">Target</label>
        <input id="goal-target" name="target" type="number" min={1} max={100000} defaultValue={goal?.target ?? 24} required className="field w-32" />
      </div>
      <div>
        <label htmlFor="goal-kind" className="label">Count</label>
        <select id="goal-kind" name="kind" defaultValue={goal?.kind ?? "books"} className="field w-36">
          <option value="books">books</option>
          <option value="pages">pages</option>
        </select>
      </div>
      <button className="pill-ink" disabled={pending}>{pending ? "Saving…" : "Save goal"}</button>
      <p role="status" className={`basis-full text-sm ${state.error ? "text-danger" : "text-ink-3"}`}>{state.error ?? state.fields?.target ?? state.message ?? ""}</p>
    </form>
  );
}
