"use client";
import { useOptimistic, useTransition } from "react";
import { toggleFollow } from "@/lib/server/actions";

export function FollowButton({ id, following }: { id: number; following: boolean }) {
  const [pending, start] = useTransition();
  const [on, set] = useOptimistic(following);
  return (
    <button
      className={on ? "pill-ghost" : "pill-ink"}
      aria-pressed={on}
      disabled={pending}
      onClick={() =>
        start(async () => {
          set(!on);
          await toggleFollow(id);
        })
      }
    >
      {on ? "Following" : "Follow"}
    </button>
  );
}
