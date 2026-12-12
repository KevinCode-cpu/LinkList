import React from "react";
import { Check, ExternalLink, RefreshCw, X } from "lucide-react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";

const actions = {
  preview: { Icon: ExternalLink, style: "border-blue-200 bg-blue-50 text-blue-800 hover:bg-blue-100 hover:text-blue-900" },
  approve: { Icon: Check, style: "border-transparent bg-emerald-700 text-white shadow-sm hover:bg-emerald-800 hover:text-white" },
  decline: { Icon: X, style: "border-rose-200 bg-white text-rose-700 hover:border-rose-300 hover:bg-rose-50 hover:text-rose-800" },
  refresh: { Icon: RefreshCw, style: "border-slate-200 bg-white text-slate-700 hover:bg-slate-50 hover:text-slate-900" },
};

export default function AdminReviewButton({ action, to, children, className = "", ...props }) {
  const { Icon, style } = actions[action];
  const content = <><Icon size={16} aria-hidden="true" className="shrink-0" />{children}</>;
  return <Button type={to ? undefined : "button"} variant="outline" asChild={Boolean(to)}
    className={`h-auto min-h-11 gap-2 rounded-xl px-4 py-2.5 text-center font-semibold focus-visible:ring-blue-600 ${style} ${className}`}
    {...props}>
    {to ? <Link to={to} target="_blank" rel="noopener noreferrer">{content}</Link> : content}
  </Button>;
}
