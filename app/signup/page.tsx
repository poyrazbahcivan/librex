import Link from "next/link";
import type { Metadata } from "next";
import { SignupForm } from "@/components/auth-forms";
import { currentUser } from "@/lib/server/auth";

export const metadata: Metadata = { title: "Create an account" };

export default async function Signup({ searchParams }: { searchParams: Promise<{ next?: string; from?: string }> }) {
  const { next = "/", from } = await searchParams;
  const user = await currentUser();
  return (
    <div className="wrap grid max-w-md py-14">
      <h1 className="text-3xl font-black">Create an account</h1>
      <p className="mt-2 text-ink-2">Free. No ads. Export or delete everything whenever you like.</p>
      <div className="mt-8"><SignupForm next={next.startsWith("/") && !next.startsWith("//") ? next : "/"} fromDemo={from === "demo" && !!user?.is_demo} /></div>
      <p className="mt-6 text-ink-2">Already have one? <Link href="/login" className="font-bold underline">Sign in</Link>.</p>
    </div>
  );
}
