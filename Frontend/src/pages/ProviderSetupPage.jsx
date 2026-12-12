import React, { useEffect, useState } from "react";
import { Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import LoadingSkeleton from "@/components/LoadingSkeleton";
import WorkflowPage, { apiError } from "../components/WorkflowPage";
import { getProviderProfile, saveProviderProfile } from "../api/profile";

function Field({ label, name, value, onChange, multiline, ...props }) {
  const Control = multiline ? Textarea : Input;
  return <div className="space-y-2"><Label htmlFor={name}>{label}</Label>
    <Control id={name} name={name} value={value ?? ""} onChange={onChange} {...props} /></div>;
}

function ProviderProfileForm({ returnTo }) {
  const navigate = useNavigate();
  const [owner, setOwner] = useState(null);
  const [profile, setProfile] = useState({});
  const [loadingError, setLoadingError] = useState("");
  const [submitError, setSubmitError] = useState("");
  const [saving, setSaving] = useState(false);
  const hasProfile = Boolean(owner?.profile?.business_name?.trim() && owner?.phone);

  useEffect(() => {
    const controller = new AbortController();
    getProviderProfile(controller.signal).then(data => {
      if (controller.signal.aborted) return;
      setOwner(data);
      setProfile({ ...data.profile, phone: data.phone });
    }).catch(() => {
      if (!controller.signal.aborted) setLoadingError("Unable to load your provider profile. Reload to try again.");
    });
    return () => controller.abort();
  }, []);

  function onChange(event) {
    const { name, value } = event.target;
    setProfile(previous => ({ ...previous, [name]: value }));
    setSubmitError("");
  }

  async function save(event) {
    event.preventDefault();
    setSaving(true);
    setSubmitError("");
    try {
      await saveProviderProfile({ business_name: profile.business_name, about: profile.about, phone: profile.phone,
        experience_years: Number(profile.experience_years), languages: profile.languages || "", address: profile.address || "" });
      navigate(returnTo || (hasProfile ? "/provider-dashboard" : "/post-job"), { replace: true });
    } catch (error) {
      setSubmitError(apiError(error, "Check your profile details and try again."));
    } finally {
      setSaving(false);
    }
  }

  return <WorkflowPage title={hasProfile ? "Edit Provider Profile" : "Create Provider Profile"}
    backTo={returnTo || "/provider-dashboard"} backLabel={returnTo ? "Back to Submission" : "Back to Dashboard"}>
    {loadingError ? <p role="alert" className="text-sm text-red-600">{loadingError}</p> : !owner ? <LoadingSkeleton /> : (
      <form onSubmit={save} className="bg-white rounded-2xl shadow-lg p-6 sm:p-8 space-y-5">
        <Field label="Business Name" name="business_name" value={profile.business_name} onChange={onChange} required minLength={2} maxLength={100} />
        <Field label="About Your Services" name="about" value={profile.about} onChange={onChange} required multiline maxLength={1200} />
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Years of Experience" name="experience_years" value={profile.experience_years} onChange={onChange} type="number" required min={0} max={80} />
          <Field label="Languages" name="languages" value={profile.languages} onChange={onChange} maxLength={150} />
        </div>
        <Field label="Callback Phone Number" name="phone" value={profile.phone} onChange={onChange} type="tel" required maxLength={30} aria-describedby="callback-contact-help" />
        <p id="callback-contact-help" className="text-sm text-gray-600">Customers can see this number after you accept their callback request.</p>
        {submitError && <p role="alert" className="text-sm text-red-600">{submitError}</p>}
        <Button type="submit" disabled={saving} className="w-full bg-gradient-to-r from-blue-600 to-blue-700 text-white h-11">
          {hasProfile ? "Save Profile" : "Save Profile and Continue"}
        </Button>
      </form>
    )}
  </WorkflowPage>;
}

export default function ProviderSetupPage() {
  const [params] = useSearchParams();
  if (params.get("step") === "service") return <Navigate replace to="/post-job" />;
  const submission = params.get("submission");
  return <ProviderProfileForm returnTo={submission && /^[0-9]+$/.test(submission) ? `/job-submissions/${submission}` : null} />;
}
