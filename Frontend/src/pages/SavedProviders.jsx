import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { getSavedProviders, removeSavedProvider, savedProviderPath } from "../api/savedProviders";

export default function SavedProvidersPage() {
  const [providers, setProviders] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(null);

  useEffect(() => {
    const controller = new AbortController();
    getSavedProviders(controller.signal).then(data => {
      if (!controller.signal.aborted) setProviders(data);
    }).catch(() => {
      if (!controller.signal.aborted) setError("Could not load your saved providers.");
    });
    return () => controller.abort();
  }, []);

  async function remove(provider) {
    setBusy(provider.saved_id);
    setError("");
    try {
      await removeSavedProvider(provider.provider_id, provider.kind);
      setProviders(previous => previous.filter(item => item.saved_id !== provider.saved_id));
    } catch {
      setError("Could not remove this provider. Try again.");
    } finally {
      setBusy(null);
    }
  }

  return <div className="max-w-6xl mx-auto p-8">
    <h1 className="text-3xl font-bold mb-8">Saved Providers</h1>
    {error && <p role="alert" className="text-red-600 mb-4">{error}</p>}
    {!providers && !error && <p role="status">Loading saved providers…</p>}
    {providers?.length === 0 && <p>No saved providers.</p>}
    {providers?.map(provider => <article key={provider.saved_id} className="bg-white shadow rounded-xl p-5 mb-4">
      <h3 className="text-xl font-bold">{provider.business_name}</h3>
      {provider.experience != null && <p>{provider.experience} years of experience</p>}
      <Link to={savedProviderPath(provider.provider_id, provider.kind)} className="text-blue-600">View Provider</Link>
      <button type="button" onClick={() => remove(provider)} disabled={busy !== null} className="ml-4 text-red-600">Remove</button>
    </article>)}
  </div>;
}
