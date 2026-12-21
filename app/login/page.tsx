import Link from "next/link";
import type { Metadata } from "next";
import { LoginForm } from "@/components/auth-forms";

export const metadata: Metadata = { title: "Sign in" };

export default async function Login({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next = "/" } = await searchParams;
  return (
    <div className="wrap grid max-w-md py-14">
      <h1 className="text-3xl font-black">Sign in</h1>
      <div className="mt-8"><LoginForm next={next.startsWith("/") && !next.startsWith("//") ? next : "/"} /></div>
      <div className="mt-6 text-ink-2">
        New here? <Link href={`/signup?next=${encodeURIComponent(next)}`} className="font-bold underline">Create an account</Link> or{" "}
        <span className="inline-block"><form action="/demo" method="post" className="inline"><button className="font-bold underline">try the demo</button></form>.</span>
      </div>
    </div>
  );
}
