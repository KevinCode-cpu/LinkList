import React, { useState } from "react";
import { Check, Clock3, Copy, Phone, X } from "lucide-react";
import { Button } from "@/components/ui/button";

const statuses = {
  accepted: { label: "Accepted", Icon: Check, className: "bg-emerald-100 text-emerald-800" },
  pending: { label: "Pending", Icon: Clock3, className: "bg-amber-100 text-amber-900" },
  rejected: { label: "Declined", Icon: X, className: "bg-slate-100 text-slate-700" },
};

export function CallbackStatus({ status }) {
  const { label, Icon, className } = statuses[status] || statuses.pending;
  return <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${className}`}>
    <Icon aria-hidden="true" size={14} />{label}
  </span>;
}

function SharedContact({ phone }) {
  const [copyStatus, setCopyStatus] = useState("");
  const dialNumber = `${phone.startsWith("+") ? "+" : ""}${phone.replace(/\D/g, "")}`;

  async function copy() {
    try {
      await navigator.clipboard.writeText(phone);
      setCopyStatus("Copied");
    } catch {
      setCopyStatus("Select the number to copy it.");
    }
  }

  return <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-blue-100 bg-blue-50 p-4">
    <div>
      <p className="text-xs font-semibold text-blue-800">Serviceman’s contact number</p>
      <p className="mt-1 select-all break-all text-lg font-bold text-slate-900 tabular-nums">{phone}</p>
    </div>
    <div className="flex flex-wrap items-center gap-2">
      {/^\+?\d+$/.test(dialNumber) && <Button asChild className="gap-2 rounded-xl bg-blue-600 text-white hover:bg-blue-700">
        <a href={`tel:${dialNumber}`}><Phone aria-hidden="true" size={16} />Call</a>
      </Button>}
      <Button type="button" variant="outline" onClick={copy} className="gap-2 rounded-xl border-blue-200 bg-white text-blue-800 hover:bg-blue-100">
        <Copy aria-hidden="true" size={16} />Copy Number
      </Button>
      <span role="status" className="text-xs font-medium text-blue-800">{copyStatus}</span>
    </div>
  </div>;
}

export default function CallbackRequestCard({ request }) {
  return <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h3 className="text-lg font-bold text-slate-900">{request.provider_name}</h3>
        <p className="mt-1 text-sm text-slate-600">Requested for {request.requested_time}</p>
      </div>
      <CallbackStatus status={request.status} />
    </div>
    {request.status === "accepted" && (request.phone
      ? <SharedContact key={request.phone} phone={request.phone} />
      : <p className="mt-3 text-sm text-slate-600">The serviceman’s contact number is currently unavailable.</p>)}
  </article>;
}
