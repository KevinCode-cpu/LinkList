import React, { useState } from "react";
import { Link } from "react-router-dom";
import { callbackTime, Empty, heading, Loading, Notice, Page, panel, providerLink, secondary, Status, useResource } from "../components/Marketplace";

export default function MyRequestsPage() {
  const [revision, refresh] = useState(0);
  const { data, error, loading } = useResource("/callbacks/my-requests", revision);
  return <Page title="My callback requests" description="Check the status of your requests and find the phone number after a provider accepts."
    action={<button className={secondary} disabled={loading} onClick={() => refresh((value) => value + 1)}>Refresh requests</button>}>
    {loading && <Loading />}
    <Notice error={error} />
    {data?.length === 0 && <Empty to="/category/all" action="Find services">You haven’t requested a callback yet.</Empty>}
    {data?.map((request) => <article className={panel + " space-y-3"} key={request.id}>
      <div className="flex flex-wrap items-center justify-between gap-2"><h2 className={heading}>{request.provider_name}</h2><Status value={request.status} /></div>
      <p className="text-slate-600">Preferred time: {callbackTime(request.requested_time)}</p>
      {request.status === "accepted" && request.phone && <a className="font-semibold text-blue-800 underline" href={"tel:" + request.phone}>Call {request.phone}</a>}
      <p><Link className="font-semibold text-blue-800 underline" to={providerLink(request.provider_id)}>{request.status === "accepted" ? "View services and leave a review" : "View provider"}</Link></p>
    </article>)}
  </Page>;
}
