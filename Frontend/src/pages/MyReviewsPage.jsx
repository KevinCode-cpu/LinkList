import React, { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import WorkflowPage, { apiError } from "../components/WorkflowPage";
import { getMyReviews } from "../api/reviews";
import { accountPath } from "../lib/session";

export default function MyReviewsPage() {
  const [params] = useSearchParams();
  const scope = params.get("scope") === "received" ? "received" : "written";
  const [reviews, setReviews] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    getMyReviews(controller.signal, scope).then(setReviews).catch(err => {
      if (!controller.signal.aborted) setError(apiError(err, "Unable to load reviews."));
    });
    return () => controller.abort();
  }, [scope]);
  return (
    <WorkflowPage title="My Reviews" backTo={scope === "received" ? "/provider-dashboard" : accountPath()}>
      <div className="space-y-3">
        {error && <p role="alert">{error}</p>}
        {!reviews && !error && <p role="status">Loading reviews…</p>}
        {reviews?.length === 0 && <p className="text-gray-600">No reviews yet.</p>}
        {reviews?.map(review => <article key={review.id} className="bg-white rounded-2xl shadow p-5">
          {review.service_id && <Link className="font-semibold text-blue-700" to={`/service/${review.service_id}`}>{review.service || "Service"}</Link>}
          <p>★ {review.rating}/5</p><p className="text-gray-600">{review.comment}</p>
        </article>)}
      </div>
    </WorkflowPage>
  );
}
