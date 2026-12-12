import React from "react";

export const postingStatus = {
  pending_review: "Pending Review", open: "Open for Applications", review_declined: "Review Declined",
  pending_verification: "Pending Verification", verification_declined: "Verification Declined",
  ready_to_publish: "Ready to Publish", published: "Published", assigned: "Assigned",
  cancelled: "Cancelled", completed: "Completed",
};

export const fileLabels = { identity: "Identity Document", photo: "Profile Picture", certificate: "Experience Certificate" };

export function minimumBooking(value) {
  return { "1": "1 hour", "2": "2 hours", half: "Half day" }[value];
}

export function workingHours(details) {
  return details?.workday_start && details.workday_end ? `${details.workday_start}–${details.workday_end}` : "";
}

export default function PostingDetails({ details }) {
  const fields = [
    ["Service Category", details.category],
    ["Location", [details.locality, details.sub_district, details.district, details.state, details.pin_code].filter(Boolean).join(", ")],
    ["Landmark", details.landmark], ["Working Days", details.availability?.join(", ")], ["Languages", details.languages?.join(", ")],
    ["Service Radius", details.service_radius_km ? `${details.service_radius_km} km` : null],
    ["Working Hours", workingHours(details)],
    ["Typical Response Time", details.response_time_minutes ? `${details.response_time_minutes} minutes` : null],
    ["Emergency Service", details.emergency_service == null ? null : details.emergency_service ? "Available" : "Unavailable"],
    ["Experience", details.experience_years == null ? null : `${details.experience_years} years`],
    ["Pricing", details.budget == null ? null : `₹${details.budget}${details.payment_type === "hourly" ? "/hour" : " fixed"}`],
    ["Minimum Booking", minimumBooking(details.minimum_booking)], ["ID Type", details.identity_type],
    ["ID Reference", details.identity_suffix ? `Ending in ${details.identity_suffix}` : null],
  ];
  return <>
    <p className="text-gray-700 whitespace-pre-line">{details.description}</p>
    <dl className="grid gap-3 sm:grid-cols-2 text-sm">
      {fields.filter(([, value]) => value).map(([label, value]) => <div key={label}>
        <dt className="font-semibold text-gray-900">{label}</dt><dd className="text-gray-600">{value}</dd>
      </div>)}
    </dl>
  </>;
}
