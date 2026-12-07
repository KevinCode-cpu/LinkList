import React, { useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../auth";
import { button, heading, Notice, Page, panel, providerLink, secondary, useResource } from "../components/Marketplace";

export function SignOutButton() {
  const { signOut } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return <div className="space-y-2">
    <button className={secondary} disabled={busy} onClick={async () => {
      setBusy(true); setError("");
      try {
        await signOut();
      } catch (error) {
        setError(error.message);
      } finally {
        setBusy(false);
      }
    }}>Sign out</button>
    <Notice error={error} />
  </div>;
}

export default function AccountPage() {
  const { user } = useAuth();
  const statistics = useResource("/dashboard/customer");
  const viewed = useResource("/recently-viewed/");
  const activities = [
    ["Callback requests", "callback_requests", "/my-requests"],
    ["Saved providers", "saved_providers", "/saved-providers"],
    ["Job posts", "jobs_posted", "/my-jobs"],
  ];
  return <Page title="My account" description={user.name} action={<SignOutButton />}>
    <Notice error={statistics.error} />
    <div className="grid gap-4 sm:grid-cols-3">
      {activities.map(([label, key, to]) => <Link className={panel + " hover:border-blue-400"} to={to} key={key}>
        <h2 className="font-semibold text-slate-800">{label}</h2>
        <p className="mt-3 text-3xl font-bold text-blue-800">{statistics.data?.[key] ?? "–"}</p>
      </Link>)}
    </div>
    <div className="flex flex-wrap gap-3">
      <Link className={secondary} to="/profile">Edit profile</Link>
      <Link className={button} to="/post-job">Post a job</Link>
    </div>
    {viewed.data?.length > 0 && <section className={panel + " space-y-3"}>
      <h2 className={heading}>Recently viewed providers</h2>
      <ul className="space-y-2">{viewed.data.slice(0, 5).map((provider) => <li key={provider.provider_id}>
        <Link className="font-semibold text-blue-800 underline" to={providerLink(provider.provider_id)}>{provider.business_name}</Link>
      </li>)}</ul>
    </section>}
  </Page>;
}
