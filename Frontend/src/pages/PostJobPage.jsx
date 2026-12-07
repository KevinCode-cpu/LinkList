import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import API, { errorMessage } from "../api/api";
import { button, CategoryField, Field, Notice, Page, panel } from "../components/Marketplace";

export default function PostJobPage() {
  const navigate = useNavigate();
  const [category, setCategory] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  async function post(event) {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget));
    setBusy(true); setNotice("");
    try {
      await API.post("/jobs/post", { ...values, category, budget: Number(values.budget) });
      navigate("/my-jobs", { replace: true });
    } catch (error) {
      setNotice(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }
  return <Page title="Post a job" description="Describe the work, your district, and your budget so providers can respond. Leave personal contact details out of the description.">
    <form className={panel + " max-w-2xl space-y-4"} onSubmit={post}>
      <Notice error={notice} />
      <Field label="Job title" name="title" minLength={3} maxLength={120} required />
      <CategoryField value={category} onChange={(event) => setCategory(event.target.value)} />
      <Field as="textarea" label="What do you need done?" name="description" minLength={10} maxLength={2000} rows={5} required />
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Budget in rupees" name="budget" type="number" min={1} max={10000000} required />
        <Field label="District" name="district" minLength={2} maxLength={100} required />
        <Field label="State" name="state" minLength={2} maxLength={100} required />
      </div>
      <button className={button} disabled={busy}>{busy ? "Posting…" : "Post job"}</button>
    </form>
  </Page>;
}
