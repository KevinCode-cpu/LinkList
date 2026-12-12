import React from "react";
import { RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import CallbackRequestCard from "../components/CallbackRequestCard";
import { useSentCallbacks } from "../lib/useSentCallbacks";

export default function MyRequestsPage() {
  const { requests, error, refresh } = useSentCallbacks();

  return <div className="mx-auto max-w-6xl px-4 py-8 sm:px-8">
    <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
      <h1 className="text-3xl font-bold text-slate-900">My Callback Requests</h1>
      <Button type="button" variant="outline" onClick={refresh} className="gap-2 rounded-xl border-blue-200 text-blue-700 hover:bg-blue-50">
        <RefreshCw aria-hidden="true" size={16} />Refresh Requests
      </Button>
    </div>
    {error && <p role="alert" className="mb-4 text-red-700">{error}</p>}
    {!requests && !error && <p role="status" className="text-slate-600">Loading your callback requests…</p>}
    {requests?.length === 0 && <p className="rounded-2xl border border-slate-200 bg-white p-5 text-slate-600">No callback requests yet.</p>}
    <div className="grid gap-4 lg:grid-cols-2">
      {requests?.map(request => <CallbackRequestCard key={request.id} request={request} />)}
    </div>
  </div>;
}
