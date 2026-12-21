import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { currentUser } from "@/lib/server/auth";
import { NewClubForm } from "@/components/community-forms";

export const metadata: Metadata = { title: "Start a club" };

export default async function NewClub() {
  const user = await currentUser();
  if (!user) redirect("/login?next=/clubs/new");
  return (
    <div className="wrap max-w-xl py-10 sm:py-14">
      <h1 className="text-3xl font-black">Start a club</h1>
      <div className="mt-8"><NewClubForm /></div>
    </div>
  );
}
