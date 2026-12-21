import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { currentUser } from "@/lib/server/auth";
import { NewListForm } from "@/components/community-forms";

export const metadata: Metadata = { title: "Start a list" };

export default async function NewList() {
  const user = await currentUser();
  if (!user) redirect("/login?next=/lists/new");
  return (
    <div className="wrap max-w-xl py-10 sm:py-14">
      <h1 className="text-3xl font-black">Start a list or prompt</h1>
      <div className="mt-8"><NewListForm demo={!!user.is_demo} /></div>
    </div>
  );
}
