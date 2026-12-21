import Link from "next/link";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { currentUser } from "@/lib/server/auth";
import { db } from "@/lib/server/db";
import { DeleteAccountForm, KeyForm, PasswordForm, ProfileForm, RevokeKey } from "@/components/settings-forms";

export const metadata: Metadata = { title: "Settings" };

export default async function Settings() {
  const user = await currentUser();
  if (!user) redirect("/login?next=/settings");
  const me = db.prepare("SELECT display_name, bio, is_private FROM users WHERE id = ?").get(user.id) as { display_name: string; bio: string; is_private: number };
  const keys = db.prepare("SELECT id, name, prefix, last_used_at, created_at FROM api_keys WHERE user_id = ? ORDER BY created_at DESC").all(user.id) as {
    id: number; name: string; prefix: string; last_used_at: number | null; created_at: number;
  }[];
  const section = "border-t-2 border-line pt-8";
  return (
    <div className="wrap max-w-2xl space-y-14 py-10 sm:py-14">
      <h1 className="text-3xl font-black sm:text-4xl">Settings</h1>
      <section className={section}>
        <h2 className="mb-6 text-xl font-black">Profile</h2>
        <ProfileForm name={me.display_name} bio={me.bio} isPrivate={!!me.is_private} />
      </section>
      {!user.is_demo && (
        <section className={section}>
          <h2 className="mb-6 text-xl font-black">Password</h2>
          <PasswordForm />
        </section>
      )}
      <section className={section}>
        <h2 className="text-xl font-black">Your data</h2>
        <p className="mt-2 text-ink-2">Download everything you have put into Librex. The CSV uses Goodreads column names, so other trackers can import it.</p>
        <div className="mt-5 flex flex-wrap gap-3">
          <a href="/settings/export?format=json" className="pill-ghost">Download JSON</a>
          <a href="/settings/export?format=csv" className="pill-ghost">Download CSV</a>
        </div>
      </section>
      <section className={section}>
        <h2 className="text-xl font-black">API keys</h2>
        <p className="mt-2 text-ink-2">Read and update your library from scripts, apps or a desk display. <Link href="/developers" className="font-bold underline">API docs</Link></p>
        {user.is_demo ? (
          <p className="mt-4 text-ink-3">Create an account to get API keys.</p>
        ) : (
          <>
            {keys.length > 0 && (
              <ul className="mt-5 divide-y-2 divide-rule border-y-2 border-rule">
                {keys.map((k) => (
                  <li key={k.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                    <span>
                      <span className="font-bold">{k.name}</span> <code className="font-mono text-sm text-ink-3">lx_{k.prefix}_…</code>
                      <span className="block text-sm text-ink-3">{k.last_used_at ? `Last used ${new Date(k.last_used_at * 1000).toLocaleDateString("en-US")}` : "Never used"}</span>
                    </span>
                    <RevokeKey id={k.id} />
                  </li>
                ))}
              </ul>
            )}
            <div className="mt-5"><KeyForm /></div>
          </>
        )}
      </section>
      <section className={section}>
        <h2 className="mb-2 text-xl font-black text-danger">Delete account</h2>
        <p className="mb-5 text-ink-2">Removes your account, library, reviews, highlights, posts, clubs you organise and swap offers. This cannot be undone. Download your data first if you want a copy.</p>
        <DeleteAccountForm username={user.username} />
      </section>
    </div>
  );
}
