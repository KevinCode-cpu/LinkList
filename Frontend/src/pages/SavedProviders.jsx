import React, { useState } from "react";
import { Link } from "react-router-dom";
import API, { errorMessage } from "../api/api";
import { Empty, heading, Loading, Notice, Page, panel, providerLink, secondary, useResource } from "../components/Marketplace";

export default function SavedProviders() {
  const [revision, refresh] = useState(0);
  const [busy, setBusy] = useState(null);
  const [notice, setNotice] = useState("");
  const { data, error, loading } = useResource("/saved-providers/", revision);
  async function remove(id) {
    setBusy(id); setNotice("");
    try {
      await API.delete("/saved-providers/" + id);
      refresh((value) => value + 1);
    } catch (error) {
      setNotice(errorMessage(error));
    } finally {
      setBusy(null);
    }
  }
  return <Page title="Saved providers">
    {loading && <Loading />}
    <Notice error={notice || error} />
    {data?.length === 0 && <Empty to="/category/all" action="Find services">You haven’t saved any providers.</Empty>}
    {data?.map((provider) => <div className={panel + " flex flex-wrap items-center justify-between gap-3"} key={provider.provider_id}>
      <Link className={heading + " hover:underline"} to={providerLink(provider.provider_id)}>{provider.business_name}</Link>
      <button className={secondary} disabled={busy !== null || loading} onClick={() => remove(provider.provider_id)}>Remove</button>
    </div>)}
  </Page>;
}
