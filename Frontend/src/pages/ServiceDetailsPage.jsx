import React, { useEffect, useState } from "react";
import API from "../api/api";
import { Link, useParams } from "react-router-dom";
import LoadingSkeleton from "@/components/LoadingSkeleton";
import { useAccessToken } from "../lib/session";
import { minimumBooking, workingHours } from "../components/PostingDetails";

const ServiceDetailsPage = () => {

  const { id } = useParams();

  const token = useAccessToken();
  const [result, setResult] = useState(null);
  const loading = result?.id !== id || result?.token !== token;
  const service = loading ? null : result.service;

  useEffect(() => {
    const controller = new AbortController();
    API.get(`/public/service/${id}`, { signal: controller.signal }).then(({ data }) => {
      if (!controller.signal.aborted) setResult({ id, token, service: data });
    }).catch(() => {
      if (!controller.signal.aborted) setResult({ id, token, service: null });
    });
    return () => controller.abort();
  }, [id, token]);

  if (loading) {
    return <LoadingSkeleton />;
}

  if (!service) {

    return (
      <div className="p-10 text-center">
        Service not found
      </div>
    );
  }

  const phone = service.profile.whatsapp;
  const digits = phone?.replace(/\D/g, "");
  const whatsapp = digits?.length === 10 && !phone.startsWith("+") ? `91${digits}` : digits;
  const callNumber = phone?.startsWith("+") ? `+${digits}` : digits;

  return (

    <div className="bg-gray-100 min-h-screen py-10 px-4">

      <div className="max-w-6xl mx-auto bg-white rounded-2xl shadow-lg p-8 grid md:grid-cols-2 gap-10">

        {/* IMAGE */}

        <div>

          <img
            src={service.profile.profile_image || "/provider-default.png"}
            alt="service"
            className="w-full rounded-2xl"
          />

        </div>

        {/* DETAILS */}

        <div>

          <h1 className="text-4xl font-bold text-gray-900">

            {service.title}

          </h1>

          <div className="mt-4 flex items-center gap-3">

            <span className="bg-green-600 text-white px-3 py-1 rounded-lg">

              {service.total_reviews ? `⭐ ${service.average_rating}` : "New"}

            </span>

            <span className="text-gray-500">

              {service.total_reviews || 0} reviews

            </span>

          </div>

          <p className="mt-6 text-gray-700 text-lg">

            {service.service.description}

          </p>

          <div className="mt-8 space-y-4 text-lg">

            <p>

              <strong>Category:</strong> {service.category_label || service.service.category}

            </p>

            <p>

              <strong>Experience:</strong> {service.service.experience_years ?? service.profile.experience_years} years

            </p>

            <p>

              <strong>Charges:</strong> {service.service.payment_type === "fixed"
                ? `₹${service.service.fixed_price}` : `₹${service.service.hourly_rate}/hour`}

            </p>

            <p>

              <strong>Location:</strong>

              {" "}

              {[service.service.locality, service.service.district, service.service.state].filter(Boolean).join(", ")}

            </p>

            <p>

              <strong>Status:</strong>

              <span className="text-green-600 ml-2">

                {service.provider.is_available && service.profile.is_available !== false ? "Available" : "Unavailable"}

              </span>

            </p>

            <p>

              <strong>Availability:</strong>

              {service.details?.availability?.join(", ") || "Confirm with the provider"}

            </p>
            {service.details?.languages?.length > 0 && <p><strong>Languages:</strong> {service.details.languages.join(", ")}</p>}
            {workingHours(service.details) && <p><strong>Working Hours:</strong> {workingHours(service.details)}</p>}
            {service.details?.service_radius_km && <p><strong>Service Radius:</strong> {service.details.service_radius_km} km</p>}
            {service.details?.response_time_minutes && <p><strong>Typical Response Time:</strong> {service.details.response_time_minutes} minutes</p>}
            {service.details?.emergency_service != null && <p><strong>Emergency Service:</strong> {service.details.emergency_service ? "Available" : "Unavailable"}</p>}
            {service.details?.minimum_booking && <p><strong>Minimum Booking:</strong> {minimumBooking(service.details.minimum_booking)}</p>}

          </div>

          <Link to={`/provider/${service.provider.id}?service=${service.id}`} className="inline-block mt-6 font-semibold text-blue-600 hover:text-blue-700">
            View Provider Profile
          </Link>

          <div className="mt-10 w-full bg-blue-600 hover:bg-blue-700 text-white py-4 rounded-xl text-lg font-semibold text-center">
            <a href={digits ? `tel:${callNumber}` : undefined}>
              <button className="..." disabled={!digits}>
                Call Provider
              </button>
            </a>
            <a
              href={digits ? `https://wa.me/${whatsapp}` : undefined}
              target="_blank"
              rel="noreferrer"
            >
              <button className="..." disabled={!digits}>
                WhatsApp
              </button>
            </a>
          </div>

        </div>

      </div>

    </div>

  );
};

export default ServiceDetailsPage;
