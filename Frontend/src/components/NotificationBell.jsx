import React, { useCallback, useEffect, useRef, useState } from "react";
import { ArrowUpRight, Bell, CheckCheck } from "lucide-react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { getNotifications, readAllNotifications, readNotification } from "../api/notifications";
import { useVisiblePolling } from "../lib/useVisiblePolling";

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });
const destinations = {
  callback_received: "/job-submissions#booking-requests",
  callback_accepted: "/my-requests",
  callback_declined: "/my-requests",
  verification_approved: "/job-submissions",
  verification_declined: "/job-submissions",
};

function notificationDestination(item) {
  if ((item.kind === "service_published" || item.kind === "service_declined") && item.target_id) {
    return `/job-submissions/${item.target_id}`;
  }
  return destinations[item.kind];
}

export default function NotificationBell() {
  const [feed, setFeed] = useState(null);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const [readError, setReadError] = useState("");
  const [markingAll, setMarkingAll] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const root = useRef(null);
  const trigger = useRef(null);
  const unread = feed?.unread_count ?? 0;
  const load = useCallback(async signal => {
    try {
      const next = await getNotifications(signal);
      if (signal.aborted) return;
      setFeed(next);
      setError("");
    } catch {
      if (!signal.aborted) setError("Couldn’t load notifications.");
    }
  }, []);
  useVisiblePolling(load, refresh);

  useEffect(() => {
    if (!open) return;
    function closeOutside(event) {
      if (!root.current?.contains(event.target)) setOpen(false);
    }
    function closeOnEscape(event) {
      if (event.key === "Escape") {
        setOpen(false);
        trigger.current?.focus();
      }
    }
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [open]);

  async function markRead(item) {
    if (item.is_read) return;
    setReadError("");
    try {
      await readNotification(item.id);
      setRefresh(value => value + 1);
    } catch {
      setReadError("Couldn’t mark the notification as read.");
    }
  }

  async function markAllRead() {
    const latest = feed?.items[0];
    if (!latest) return;
    setReadError("");
    setMarkingAll(true);
    try {
      await readAllNotifications(latest.id);
      setRefresh(value => value + 1);
    } catch {
      setReadError("Couldn’t mark the notifications as read.");
    } finally {
      setMarkingAll(false);
    }
  }

  return <div ref={root} className="relative">
    <Button
      ref={trigger}
      type="button"
      variant="outline"
      size="icon"
      className="relative h-10 w-10 rounded-full border-blue-100 bg-white/90 text-blue-700 shadow-sm hover:bg-blue-50 hover:text-blue-800 focus-visible:ring-blue-500"
      aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"}
      aria-expanded={open}
      aria-controls={open ? "recent-notifications" : undefined}
      onClick={() => {
        if (!open) setRefresh(value => value + 1);
        setOpen(!open);
      }}
    >
      <Bell size={19} aria-hidden="true" />
      {unread > 0 && <span aria-hidden="true" className="absolute -right-1 -top-1 flex min-h-[19px] min-w-[19px] items-center justify-center rounded-full border-2 border-white bg-blue-700 px-0.5 text-[10px] font-bold leading-none text-white">
        {unread > 99 ? "99+" : unread}
      </span>}
    </Button>
    {open && <section
      id="recent-notifications"
      aria-labelledby="notification-heading"
      className="fixed inset-x-3 top-14 z-50 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl sm:top-16 md:absolute md:inset-x-auto md:right-0 md:top-full md:mt-2 md:w-96"
    >
      <div className="flex items-center justify-between gap-2 border-b border-slate-100 px-4 py-3">
        <h2 id="notification-heading" className="font-bold text-slate-900">Notifications</h2>
        {unread > 0 && <Button type="button" variant="ghost" size="sm" disabled={markingAll}
          className="gap-1.5 rounded-lg text-xs text-blue-700 hover:bg-blue-50 hover:text-blue-800"
          onClick={markAllRead}><CheckCheck aria-hidden="true" size={16} />{markingAll ? "Marking…" : "Mark all as read"}</Button>}
      </div>
      {readError && <p className="px-4 py-2 text-sm text-red-700" role="alert">{readError}</p>}
      {error && <p className="px-4 py-3 text-sm text-slate-700" role="status">
        {error} <button type="button" className="font-semibold text-blue-700 underline" onClick={() => setRefresh(value => value + 1)}>Retry</button>
      </p>}
      {!feed && !error && <p className="px-4 py-6 text-sm text-slate-600" role="status">Loading notifications…</p>}
      {feed?.items.length === 0 && !error && <div className="flex flex-col items-center gap-2 px-4 py-8 text-center text-sm text-slate-600">
        <Bell aria-hidden="true" size={22} className="text-blue-600" />No notifications yet.
      </div>}
      <ul className="max-h-[min(60dvh,26rem)] divide-y divide-slate-100 overflow-y-auto overscroll-contain">
        {feed?.items.map(item => {
          const to = notificationDestination(item);
          const className = `flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-blue-100/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-500 ${item.is_read ? "bg-white" : "bg-blue-50/70"}`;
          const content = <>
            <span aria-hidden="true" className={`mt-1.5 size-2 shrink-0 rounded-full ${item.is_read ? "bg-transparent" : "bg-blue-600"}`} />
            <span className="min-w-0 flex-1">
              {!item.is_read && <span className="sr-only">Unread. </span>}
              <span className="block text-sm font-semibold text-slate-900">{item.title}</span>
              <span className="mt-0.5 block break-words text-sm text-slate-600">{item.message}</span>
              {item.created_at && <time dateTime={item.created_at} className="mt-1 block text-xs text-slate-500">{dateFormat.format(new Date(item.created_at))}</time>}
            </span>
            {to && <ArrowUpRight aria-hidden="true" size={16} className="mt-0.5 shrink-0 text-slate-500" />}
          </>;
          return <li key={item.id}>{to
            ? <Link className={className} to={to} onClick={() => { setOpen(false); markRead(item); }}>{content}</Link>
            : <button className={className} type="button" onClick={() => markRead(item)}>{content}</button>}
          </li>;
        })}
      </ul>
    </section>}
  </div>;
}
