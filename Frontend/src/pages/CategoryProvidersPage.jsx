import React, { useCallback, useEffect, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { getProviderListings } from "../api/providers";
import { getDemoProviders } from "../api/demoProviders";
import {
  getSavedProviders, removeSavedProvider, saveProvider, savedProviderKey, savedProviderPath,
} from "../api/savedProviders";
import { useDistrict } from "../lib/locationPreference";
import { useAccessToken } from "../lib/session";
import { useVisiblePolling } from "../lib/useVisiblePolling";
import { useServicePostAccess } from "../lib/servicePostAccess";

function ProviderCards({ providers, kind, bookmarks, savingDisabled, onSave }) {
  return <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
    {providers.map(provider => {
      const key = savedProviderKey(provider.id, kind);
      const saved = bookmarks.has(key);
      const example = kind === "example";
      const available = provider.is_available === true || provider.is_available === "true";
      const profilePath = savedProviderPath(provider.id, kind)
        + (provider.service_id ? `?service=${provider.service_id}` : "");
      return <article key={provider.service_id || key} className="relative bg-white rounded-2xl shadow-md hover:shadow-xl transition-all duration-300 p-5 hover:-translate-y-1">
        <div className="flex flex-col items-center">
          <img src="/provider-default.png" alt={provider.business_name} className="w-24 h-24 rounded-full object-cover border-4 border-blue-100" />
          <h2 className="mt-4 font-bold text-lg text-center">{provider.business_name}</h2>
          {provider.service_title && <p className="text-gray-600 text-sm text-center">{provider.service_title}</p>}
          <div className="mt-2 flex items-center gap-2">
            <div className={`w-3 h-3 rounded-full ${available ? "bg-green-500" : "bg-red-500"}`} />
            <span className="text-sm">{available ? "Available" : "Unavailable"}</span>
          </div>
          <div className="mt-2">
            <p className="text-yellow-600 font-semibold">{provider.rating > 0 ? `⭐ ${provider.rating}` : "New"}</p>
            {!example && provider.is_verified && <p className="text-green-600 text-sm font-medium">✔ Verified Provider</p>}
          </div>
          {provider.experience != null && <p className="text-gray-600 text-sm">{provider.experience} Years Experience</p>}
          <p className="font-semibold text-blue-600 mt-2">{provider.payment_type === "base"
            ? `Starts from ₹${provider.base_price}` : `₹${provider.hourly_rate}/hour`}</p>
          {provider.jobs_completed != null && <p className="text-gray-600 text-sm mt-2">💼 {provider.jobs_completed} Jobs Completed</p>}
          {provider.response_rate != null && <p className="text-gray-600 text-sm">⚡ {provider.response_rate}% Response Rate</p>}
          <p className="text-gray-600 text-sm">📍 {[provider.district, provider.state].filter(Boolean).join(", ")}</p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            <Link to={profilePath} className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg after:absolute after:inset-0">View Profile</Link>
            <button type="button" aria-pressed={saved} disabled={savingDisabled} onClick={() => onSave(provider.id, kind)}
              className="relative z-10 border border-blue-200 text-blue-700 hover:bg-blue-50 px-4 py-2 rounded-lg">
              {saved ? "Saved" : "Save Provider"}
            </button>
          </div>
        </div>
      </article>;
    })}
  </div>;
}

export default function CategoryProvidersPage() {
  const { category } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const token = useAccessToken();
  const { canViewServicePosts } = useServicePostAccess();
  const params = new URLSearchParams(location.search);
  const serviceKey = params.get("service") || location.state?.serviceKey;
  const district = useDistrict();
  const activeDistrict = params.get("allDistricts") === "1" ? "" : district;
  const [results, setResults] = useState(null);
  const [samples, setSamples] = useState(null);
  const [bookmarks, setBookmarks] = useState({ token: null, keys: new Set() });
  const [saving, setSaving] = useState(null);
  const [saveError, setSaveError] = useState("");
  const keys = bookmarks.token === token ? bookmarks.keys : new Set();

  const loadListings = useCallback(async signal => {
    try {
      const providers = await getProviderListings(category, serviceKey, signal);
      if (!signal.aborted) setResults({ category, serviceKey, providers });
    } catch {
      if (!signal.aborted) setResults(previous => ({ category, serviceKey, error: true,
        providers: previous?.category === category && previous?.serviceKey === serviceKey ? previous.providers : [] }));
    }
  }, [category, serviceKey]);
  useVisiblePolling(loadListings);

  useEffect(() => {
    const controller = new AbortController();
    getDemoProviders(category, serviceKey, controller.signal).then(providers => {
      if (!controller.signal.aborted) setSamples({ category, serviceKey, providers });
    }).catch(() => {});
    return () => controller.abort();
  }, [category, serviceKey]);

  useEffect(() => {
    if (!token) return;
    const controller = new AbortController();
    getSavedProviders(controller.signal).then(providers => {
      if (!controller.signal.aborted) setBookmarks({ token, keys: new Set(providers.map(
        provider => savedProviderKey(provider.provider_id, provider.kind),
      )) });
    }).catch(() => {
      if (!controller.signal.aborted) {
        setBookmarks({ token, keys: new Set() });
        setSaveError("Could not load your saved providers.");
      }
    });
    return () => controller.abort();
  }, [token]);

  async function toggleSave(id, kind) {
    if (!token) {
      navigate("/login", { state: { from: location } });
      return;
    }
    if (saving) return;
    const key = savedProviderKey(id, kind);
    setSaving(key);
    setSaveError("");
    try {
      const result = await (keys.has(key) ? removeSavedProvider(id, kind) : saveProvider(id, kind));
      setBookmarks(previous => {
        const next = new Set(previous.token === token ? previous.keys : []);
        if (result.saved) next.add(key); else next.delete(key);
        return { token, keys: next };
      });
    } catch {
      setSaveError("Could not update your saved providers. Try again.");
    } finally {
      setSaving(null);
    }
  }

  const current = results?.category === category && results?.serviceKey === serviceKey;
  const inDistrict = provider => !activeDistrict || provider.district?.trim().toLowerCase() === activeDistrict.trim().toLowerCase();
  const real = current ? results.providers.filter(inDistrict) : [];
  const examples = samples?.category === category && samples?.serviceKey === serviceKey ? samples.providers.filter(inDistrict) : [];
  const cardProps = { bookmarks: keys, savingDisabled: Boolean(saving || (token && bookmarks.token !== token)), onSave: toggleSave };
  if (serviceKey) params.set("service", serviceKey);
  if (activeDistrict) params.set("allDistricts", "1"); else params.delete("allDistricts");

  return <div className="max-w-7xl mx-auto p-6">
    <div className="flex flex-wrap justify-between gap-3 items-baseline mb-8">
      <h1 className="text-4xl font-bold capitalize">{category} Providers</h1>
      {canViewServicePosts && <Link to="/job-submissions" className="text-blue-700 font-semibold">My Service Posts</Link>}
    </div>
    {district && <Link className="inline-block text-blue-700 mb-4 font-semibold" to={{ search: params.toString() }}>
      {activeDistrict ? "See All Districts" : `Show ${district} Only`}
    </Link>}
    {saveError && <p role="alert" className="mb-4 text-red-600">{saveError}</p>}
    {!current ? <p role="status" className="text-gray-600">Loading providers…</p> : <>
      <section aria-label="Published service listings">
        {real.length > 0 ? <ProviderCards kind="provider" providers={real} {...cardProps} />
          : <p role={results.error ? "alert" : "status"} className="text-gray-600">
            {results.error ? "Published providers could not be loaded. Please try again."
              : `No providers have published a listing for this service${activeDistrict ? ` in ${activeDistrict}` : ""} yet.`}
          </p>}
        {real.length === 0 && !results.error &&
          <Link className="inline-block font-semibold text-blue-700 mt-2" to="/post-job">List Your Services</Link>}
      </section>
      {examples.length > 0 && <details open={real.length === 0} className="mt-8">
        <summary className="cursor-pointer text-xl font-bold">Example Listings</summary>
        <p className="text-sm text-gray-600 mt-1 mb-4">Sample profiles for browsing.</p>
        <ProviderCards kind="example" providers={examples} {...cardProps} />
      </details>}
    </>}
  </div>;
}
