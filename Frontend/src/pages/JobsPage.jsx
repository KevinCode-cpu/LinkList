import React, { useState } from "react";
import { Link } from "react-router-dom";
import API, { errorMessage } from "../api/api";
import { button, Empty, Field, heading, Loading, money, Notice, Page, panel, providerLink, secondary, Status, useResource } from "../components/Marketplace";

function JobSummary({ job }) {
  return <>
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 className={heading}>{job.title}</h2><Status value={job.status} />
    </div>
    <p className="text-sm text-slate-600">{[job.district, job.state].filter(Boolean).join(", ")} · {money.format(job.budget)}</p>
    <p className="whitespace-pre-wrap text-slate-700">{job.description}</p>
  </>;
}

function Applications({ job, onChange }) {
  const resource = useResource("/applications/job/" + job.id, job.status);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  async function accept(id) {
    setBusy(true); setNotice("");
    try {
      await API.post("/applications/accept", null, { params: { application_id: id } });
      onChange();
    } catch (error) {
      setNotice(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }
  return <div className="space-y-3 border-t border-slate-200 pt-3">
    <h3 className="font-semibold">Applications</h3>
    {resource.loading && <Loading />}
    <Notice error={notice || resource.error} />
    {resource.data?.length === 0 && <p className="text-slate-600">No applications yet.</p>}
    {resource.data?.map((entry) => <div key={entry.id} className="space-y-2 rounded-lg bg-slate-50 p-3">
      <div className="flex flex-wrap gap-3"><Link className="font-semibold text-blue-800 underline" to={providerLink(entry.provider_id)}>{entry.provider_name}</Link><Status value={entry.status} /></div>
      <p className="font-semibold">{money.format(entry.proposed_price)}</p>
      <p className="whitespace-pre-wrap text-slate-700">{entry.message}</p>
      {job.status === "open" && entry.status === "pending" &&
        <button className={button} disabled={busy} onClick={() => accept(entry.id)}>Accept application</button>}
    </div>)}
  </div>;
}

function CustomerJob({ job, refresh }) {
  const [expanded, setExpanded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  async function close() {
    setBusy(true); setNotice("");
    try {
      await API.patch("/jobs/" + job.id + "/close");
      refresh();
    } catch (error) {
      setNotice(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }
  return <article className={panel + " space-y-3"}>
    <JobSummary job={job} />
    <Notice error={notice} />
    <div className="flex flex-wrap gap-3">
      <button className={secondary} aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>{expanded ? "Hide applications" : "View applications"}</button>
      {job.status === "open" && <button className={secondary} disabled={busy} onClick={close}>Close job</button>}
    </div>
    {expanded && <Applications job={job} onChange={refresh} />}
  </article>;
}

function ProviderJob({ job, application, refresh }) {
  const [expanded, setExpanded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  async function apply(event) {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.currentTarget));
    setBusy(true); setNotice("");
    try {
      await API.post("/applications/apply", { ...data, proposed_price: Number(data.proposed_price) }, { params: { job_id: job.id } });
      refresh(); setExpanded(false);
    } catch (error) {
      setNotice(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }
  return <article className={panel + " space-y-3"}>
    <JobSummary job={job} />
    <Notice error={notice} />
    {application ? <p className="text-sm">Your application is <strong>{application.status}</strong>.</p> :
      <button className={secondary} aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>{expanded ? "Cancel application" : "Apply for this job"}</button>}
    {expanded && <form onSubmit={apply} className="max-w-md space-y-3">
      <Field label="Proposed price in rupees" name="proposed_price" type="number" min={1} max={10000000} required />
      <Field label="Message to the customer" name="message" as="textarea" minLength={3} maxLength={1000} required />
      <button className={button} disabled={busy}>Send application</button>
    </form>}
  </article>;
}

export default function JobsPage({ provider = false }) {
  const [revision, reload] = useState(0);
  const refresh = () => reload((value) => value + 1);
  const jobs = useResource(provider ? "/jobs/" : "/jobs/mine", revision);
  const applications = useResource(provider ? "/applications/mine" : null, revision);
  return <Page title={provider ? "Find jobs" : "My job posts"} action={!provider && <Link className={button} to="/post-job">Post a job</Link>}>
    {(jobs.loading || applications.loading) && <Loading />}
    <Notice error={jobs.error || applications.error} />
    {jobs.data?.length === 0 && <Empty>{provider ? "No open jobs right now." : "You haven’t posted a job yet."}</Empty>}
    {jobs.data?.map((job) => provider
      ? <ProviderJob key={job.id} job={job} application={applications.data?.find((entry) => entry.job_id === job.id)} refresh={refresh} />
      : <CustomerJob key={job.id} job={job} refresh={refresh} />)}
    {provider && <section className={panel + " space-y-3"}>
      <h2 className={heading}>My applications</h2>
      {applications.data?.length === 0 && <p className="text-slate-600">You haven’t applied for a job.</p>}
      {applications.data?.map((entry) => <div key={entry.id} className="flex flex-wrap gap-3 border-t border-slate-200 pt-3">
        <p className="grow font-semibold">{entry.title} · {money.format(entry.proposed_price)}</p><Status value={entry.status} />
      </div>)}
    </section>}
  </Page>;
}
