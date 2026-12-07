import React, { useState } from "react";
import API, { errorMessage } from "../api/api";
import { useAuth } from "../auth";
import { button, Field, Loading, Notice, Page, panel, useResource } from "../components/Marketplace";

const fields = [
  ["full_name", "Full name", "text", 100],
  ["phone", "Phone number", "tel", 16],
  ["address", "Address", "text", 250],
  ["locality", "Locality", "text", 100],
  ["district", "District", "text", 100],
  ["state", "State", "text", 100],
  ["pin_code", "PIN code", "text", 10],
];

export default function ProfilePage() {
  const { refresh, user } = useAuth();
  const profile = useResource("/profile/me");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState({});
  async function save(event) {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.currentTarget));
    data.phone = data.phone.trim() || null;
    setBusy(true);
    setNotice({});
    try {
      await API.put("/profile/me", data);
      await refresh();
      setNotice({ message: "Profile updated." });
    } catch (error) {
      setNotice({ error: errorMessage(error) });
    } finally {
      setBusy(false);
    }
  }
  return <Page title="Edit profile">
    <Notice error={profile.error} />
    {profile.loading && <Loading />}
    {profile.data && <form className={panel + " max-w-2xl space-y-5"} onSubmit={save}>
      <p className="text-sm text-slate-600">{profile.data.email}</p>
      {user.role === "provider" && <p className="text-sm text-slate-600">A customer can see your current callback number after you accept their request.</p>}
      <Notice error={notice.error}>{notice.message}</Notice>
      <div className="grid gap-4 sm:grid-cols-2">
        {fields.map(([key, label, type, limit]) => <Field key={key} label={label} name={key} type={type} maxLength={limit}
          required={key === "full_name"} minLength={key === "full_name" ? 2 : undefined} defaultValue={profile.data[key] || ""} />)}
      </div>
      <button className={button} disabled={busy}>Save changes</button>
    </form>}
  </Page>;
}
