import React, { useEffect, useState } from "react";
import { Helmet } from "react-helmet";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { ArrowLeft, Briefcase } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import LoadingSkeleton from "@/components/LoadingSkeleton";
import { getProviderProfile, saveProviderProfile } from "../api/profile";
import { createService, getServiceCatalog } from "../api/services";
import { getVerification } from "../api/verification";
import { categories } from "../data/categoriesData";

const selectClass = "flex h-10 w-full rounded-md border-2 border-gray-200 bg-white px-3 py-2 text-sm text-gray-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-200";

function Field({ label, name, value, onChange, multiline, ...props }) {
  const Control = multiline ? Textarea : Input;
  return (
    <div className="space-y-2">
      <Label htmlFor={name}>{label}</Label>
      <Control id={name} name={name} value={value ?? ""} onChange={onChange} {...props} />
    </div>
  );
}

function errorMessage(error, fallback) {
  const detail = error.response?.data?.detail;
  return typeof detail === "string" ? detail : fallback;
}

export default function ProviderSetupPage() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const publishing = params.get("step") === "service";
  const [owner, setOwner] = useState(null);
  const [profile, setProfile] = useState({});
  const [listing, setListing] = useState({ payment_type: "hourly" });
  const [catalog, setCatalog] = useState(null);
  const [loadError, setLoadError] = useState("");
  const [submitError, setSubmitError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([getProviderProfile(controller.signal), getVerification(controller.signal)]).then(([data, verification]) => {
      if (controller.signal.aborted) return;
      setOwner({ ...data, verification });
      setProfile({ ...data.profile, phone: data.phone });
    }).catch(() => {
      if (!controller.signal.aborted) setLoadError("Unable to load your provider profile. Please reload to try again.");
    });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (!publishing) return;
    const controller = new AbortController();
    getServiceCatalog(controller.signal).then(data => {
      if (!controller.signal.aborted) setCatalog(data);
    }).catch(() => {
      if (!controller.signal.aborted) setCatalog([]);
    });
    return () => controller.abort();
  }, [publishing]);

  function updateForm(setForm, event) {
    const { name, value } = event.target;
    setForm(previous => ({ ...previous, [name]: value }));
    setSubmitError("");
  }

  const onProfileChange = event => updateForm(setProfile, event);
  const onListingChange = event => updateForm(setListing, event);
  const hasProfile = Boolean(owner?.profile?.business_name?.trim() && owner?.phone);
  const showListing = publishing && hasProfile;
  const title = showListing ? "Publish a Service" : hasProfile ? "Edit Provider Profile" : "Create Provider Profile";

  async function saveProfile(event) {
    event.preventDefault();
    setSubmitting(true);
    setSubmitError("");
    try {
      const saved = await saveProviderProfile({
        business_name: profile.business_name,
        about: profile.about,
        phone: profile.phone,
        experience_years: Number(profile.experience_years),
        languages: profile.languages || "",
        address: profile.address || "",
      });
      setOwner({ ...saved, verification: owner.verification });
      setProfile({ ...saved.profile, phone: saved.phone });
      if (!hasProfile) setParams({ step: "service" }, { replace: true });
      else navigate("/provider-dashboard");
    } catch (error) {
      setSubmitError(errorMessage(error, "Check your profile details and try again."));
    } finally {
      setSubmitting(false);
    }
  }

  async function publishService(event) {
    event.preventDefault();
    setSubmitting(true);
    setSubmitError("");
    const { price, ...details } = listing;
    try {
      const published = await createService({
        ...details,
        experience_years: owner.profile.experience_years ?? 0,
        [details.payment_type === "fixed" ? "fixed_price" : "hourly_rate"]: Number(price),
      });
      navigate("/provider-dashboard", { replace: true, state: { publishedServiceId: published.id } });
    } catch (error) {
      setSubmitError(errorMessage(error, "Check your listing details and try again."));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="bg-gradient-to-br from-gray-50 to-blue-50 pt-8 pb-16">
      <Helmet><title>{title} - LinkList</title></Helmet>
      <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8">
        <Link to="/provider-dashboard" className="flex items-center space-x-2 text-gray-600 hover:text-blue-600 mb-6 transition-colors">
          <ArrowLeft className="w-5 h-5" /><span>Back to Dashboard</span>
        </Link>
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-16 h-16 bg-gradient-to-br from-blue-600 to-blue-700 rounded-2xl mb-4">
            <Briefcase className="w-8 h-8 text-white" />
          </div>
          <h1 className="text-2xl sm:text-3xl md:text-4xl font-bold text-gray-900 mb-2">{title}</h1>
        </div>

        {loadError ? <p role="alert" className="text-sm text-red-600">{loadError}</p> : !owner ? <LoadingSkeleton /> : showListing && owner.verification.status !== "approved" ? (
          <div className="bg-white rounded-2xl shadow-lg p-6 sm:p-8 space-y-3">
            <p className="text-gray-700">Provider verification must be approved before publishing a service.</p>
            <Link to="/provider-verification" className="font-semibold text-blue-700">Open Provider Verification</Link>
          </div>
        ) : (
          <form onSubmit={showListing ? publishService : saveProfile} className="bg-white rounded-2xl shadow-lg p-6 sm:p-8 space-y-5">
            {showListing ? (
              <>
                <Field label="Listing Title" name="title" value={listing.title} onChange={onListingChange} required minLength={3} maxLength={100} />
                <div className="space-y-2">
                  <Label htmlFor="category">Service Category</Label>
                  <select id="category" name="category" value={listing.category || ""} onChange={onListingChange} required className={selectClass}>
                    <option value="">{catalog ? "Choose a service" : "Loading services…"}</option>
                    {catalog && categories.map(group => (
                      <optgroup key={group.id} label={group.name}>
                        {catalog.filter(service => service.group === group.id).map(service => (
                          <option key={service.key} value={service.key}>{service.label}</option>
                        ))}
                      </optgroup>
                    ))}
                  </select>
                  {catalog?.length === 0 && <p role="alert" className="text-sm text-red-600">Unable to load services. Please reload to try again.</p>}
                </div>
                <Field label="Description" name="description" value={listing.description} onChange={onListingChange} required multiline maxLength={2000} />
                <div className="grid gap-5 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="payment_type">Pricing Type</Label>
                    <select id="payment_type" name="payment_type" value={listing.payment_type} onChange={onListingChange} className={selectClass}>
                      <option value="hourly">Hourly</option>
                      <option value="fixed">Fixed Price</option>
                    </select>
                  </div>
                  <Field label={listing.payment_type === "fixed" ? "Fixed Price (₹)" : "Hourly Rate (₹)"} name="price" value={listing.price} onChange={onListingChange} type="number" required min="0.01" max="1000000" step="0.01" />
                  <Field label="Locality" name="locality" value={listing.locality} onChange={onListingChange} required maxLength={100} />
                  <Field label="District" name="district" value={listing.district} onChange={onListingChange} required maxLength={100} />
                  <Field label="State" name="state" value={listing.state} onChange={onListingChange} required maxLength={100} />
                  <Field label="PIN Code" name="pin_code" value={listing.pin_code} onChange={onListingChange} required inputMode="numeric" pattern="[0-9]{6}" maxLength={6} />
                </div>
              </>
            ) : (
              <>
                {publishing && <p className="text-sm text-gray-600">Complete your profile to publish a listing.</p>}
                <Field label="Business Name" name="business_name" value={profile.business_name} onChange={onProfileChange} required minLength={2} maxLength={100} />
                <Field label="About Your Services" name="about" value={profile.about} onChange={onProfileChange} required multiline maxLength={1200} />
                <div className="grid gap-5 sm:grid-cols-2">
                  <Field label="Years of Experience" name="experience_years" value={profile.experience_years} onChange={onProfileChange} type="number" required min={0} max={80} />
                  <Field label="Languages" name="languages" value={profile.languages} onChange={onProfileChange} maxLength={150} />
                </div>
                <Field label="Callback Phone Number" name="phone" value={profile.phone} onChange={onProfileChange} type="tel" required maxLength={30} aria-describedby="callback-contact-help" />
                <p id="callback-contact-help" className="text-sm text-gray-600">Customers can see this number after you accept their callback request.</p>
              </>
            )}
            {submitError && <p role="alert" className="text-sm text-red-600">{submitError}</p>}
            <Button type="submit" disabled={submitting || (showListing && !catalog?.length)} className="w-full bg-gradient-to-r from-blue-600 to-blue-700 text-white h-11">
              {showListing ? "Publish Service" : hasProfile ? "Save Profile" : "Save Profile and Continue"}
            </Button>
          </form>
        )}
      </div>
    </div>
  );
}
