import React, { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import WorkflowPage, { apiError, selectClass } from "../components/WorkflowPage";
import { submitPosting } from "../api/postings";
import { getProviderProfile } from "../api/profile";
import { getVerification } from "../api/verification";
import { allServices, categories } from "../data/categoriesData";
import { useServicePostAccess } from "../lib/servicePostAccess";

const days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const languages = ["Hindi", "English", "Bengali", "Tamil", "Telugu", "Other"];
const documentTypes = [["sample", "Sample PDF for testing"], ["aadhaar", "Aadhaar"], ["pan", "PAN"],
  ["voter", "Voter ID"], ["passport", "Passport"], ["other", "Other government ID"]];

function Checkboxes({ label, values, selected, onChange }) {
  return <fieldset className="space-y-2">
    <legend className="text-sm font-semibold text-gray-900">{label} <span className="text-red-500">*</span></legend>
    <div className="flex flex-wrap gap-3">
      {values.map(value => <label key={value} className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={selected.includes(value)} onChange={() => onChange(value)} />{value}
      </label>)}
    </div>
  </fieldset>;
}

function Field({ label, name, value, onChange, required, ...props }) {
  return <div className="space-y-2"><Label htmlFor={name}>{label}{required && <span className="text-red-500"> *</span>}</Label>
    <Input id={name} name={name} value={value ?? ""} onChange={onChange} required={required} {...props} /></div>;
}

export default function PostJobPage() {
  const navigate = useNavigate();
  const { canViewServicePosts, markServicePosted } = useServicePostAccess();

  const [form, setForm] = useState({ payment_type: "fixed", availability: [], languages: [], background_consent: false });
  const [files, setFiles] = useState({});
  const [owner, setOwner] = useState(null);
  const [verification, setVerification] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [reference] = useState(() => window.crypto.randomUUID());

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([getVerification(controller.signal), getProviderProfile(controller.signal)]).then(([proof, profile]) => {
      if (controller.signal.aborted) return;
      setVerification(proof);
      setOwner(profile);
      setForm(previous => ({ ...previous,
        business_name: previous.business_name ?? profile.profile?.business_name ?? localStorage.getItem("user_name") ?? "",
        callback_phone: previous.callback_phone ?? profile.phone ?? "",
      }));
    }).catch(err => {
      if (!controller.signal.aborted) setError(apiError(err, "Unable to load your service profile. Reload this page to retry."));
    });
    return () => controller.abort();
  }, []);

  function update(name, value) {
    setForm(previous => ({ ...previous, [name]: value }));
    setError("");
  }

  function change(event) {
    const { name, value } = event.target;
    update(name, value);
  }

  function toggle(name, value) {
    setForm(previous => ({ ...previous, [name]: previous[name].includes(value)
      ? previous[name].filter(item => item !== value) : [...previous[name], value] }));
    setError("");
  }

  function upload(kind, event) {
    setFiles(previous => ({ ...previous, [kind]: event.target.files?.[0] || null }));
    setError("");
  }

  const existingProof = (verification?.status === "approved"
    || (verification?.status === "pending" && verification.document_type !== "sample"));
  const needProof = !existingProof;

  async function submit(event) {
    event.preventDefault();
    if (saving) return;
    const documents = Object.values(files).filter(Boolean);
    if (!form.availability.length || !form.languages.length) return setError("Choose at least one working day and one language.");
    if (Boolean(form.workday_start) !== Boolean(form.workday_end)) return setError("Enter both the start and end time for working hours.");
    if (needProof && !files.identity) return setError("Upload a government ID or sample PDF.");
    if (files.identity && !form.identity_type) return setError("Choose the type of identity document.");
    if (documents.length && !form.background_consent) return setError("Confirm that staff may review your attachments.");
    if (documents.some(file => file.size > 5 * 1024 * 1024)) return setError("Each attachment must be 5 MB or smaller.");
    setSaving(true);
    setError("");
    try {
      const saved = await submitPosting({ ...form, budget: Number(form.budget), identity_type: form.identity_type || null,
        minimum_booking: form.minimum_booking || null, experience_years: form.experience_years ? Number(form.experience_years) : null,
        service_radius_km: form.service_radius_km ? Number(form.service_radius_km) : null,
        workday_start: form.workday_start || null, workday_end: form.workday_end || null,
        response_time_minutes: form.response_time_minutes ? Number(form.response_time_minutes) : null,
        emergency_service: Boolean(form.emergency_service),
      }, files, reference);
      markServicePosted();
      navigate("/job-submissions", { replace: true, state: { submissionId: saved.id } });
    } catch (err) {
      setError(apiError(err, "Check your job details and attachments and try again."));
    } finally {
      setSaving(false);
    }
  }

  return (
    <WorkflowPage title="Post Job" description="Offer a service from your LinkList account."
      backTo="/account" backLabel="Back to My Account">
      <form className="bg-white rounded-2xl shadow-xl p-6 sm:p-8 space-y-6" onSubmit={submit}>
        <Field label="Service Title" name="title" value={form.title} onChange={change} required minLength={3} maxLength={100} placeholder="e.g. Electrician for home wiring" />
        <div className="space-y-2">
          <Label htmlFor="category">Service Category <span className="text-red-500">*</span></Label>
          <select id="category" name="category" value={form.category || ""} onChange={change} className={selectClass} required>
            <option value="">Select a category</option>
            {categories.map(group => <optgroup key={group.id} label={group.name}>
              {allServices.filter(service => service.categoryId === group.id).map(service => (
                <option key={service.id} value={service.imageKey}>{service.name}</option>
              ))}
            </optgroup>)}
          </select>
        </div>
        <section className="space-y-4">
          {!owner?.profile?.business_name && <Field label="Business or Display Name" name="business_name" value={form.business_name}
            onChange={change} required minLength={2} maxLength={100} />}
          <Field label="Callback Phone Number" name="callback_phone" value={form.callback_phone}
            onChange={change} required type="tel" maxLength={30} aria-describedby="callback-privacy" />
          <p id="callback-privacy" className="text-sm text-gray-600">Customers see your number after you accept their callback request.</p>
        </section>
        <section className="space-y-4">
          <h2 className="font-semibold text-gray-900">Detailed Location</h2>
          <Field label="Locality" name="locality" value={form.locality} onChange={change} required maxLength={100} />
          <Field label="Landmark" name="landmark" value={form.landmark} onChange={change} maxLength={100} />
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Sub-District / Tehsil" name="sub_district" value={form.sub_district} onChange={change} required maxLength={100} />
            <Field label="District" name="district" value={form.district} onChange={change} required maxLength={100} />
            <Field label="State" name="state" value={form.state} onChange={change} required maxLength={100} />
            <Field label="PIN Code" name="pin_code" value={form.pin_code} onChange={change} required inputMode="numeric" maxLength={6} pattern="[0-9]{6}" />
          </div>
        </section>
        <Checkboxes label="Availability / Working Days" values={days} selected={form.availability} onChange={value => toggle("availability", value)} />
        <section className="space-y-4">
          <h2 className="font-semibold text-gray-900">Service Coverage and Hours</h2>
          <Field label="Service Radius (km)" name="service_radius_km"
            value={form.service_radius_km} onChange={change} type="number" min={1} max={500} step={1} required />
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Working Hours From" name="workday_start" value={form.workday_start} onChange={change} type="time" />
            <Field label="Working Hours Until" name="workday_end" value={form.workday_end} onChange={change} type="time" />
          </div>
          <Field label="Typical Response Time (minutes)" name="response_time_minutes" value={form.response_time_minutes}
            onChange={change} type="number" min={1} max={10080} step={1} />
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={Boolean(form.emergency_service)}
            onChange={event => update("emergency_service", event.target.checked)} />Offer emergency service</label>
        </section>
        <section className="space-y-4">
          <h2 className="font-semibold text-gray-900">Identity Verification</h2>
          {existingProof ? <p className="text-sm text-gray-600">Your ID is already {verification.status === "approved" ? "approved" : "under review"}.</p> : <>
            <div className="space-y-2">
              <Label htmlFor="identity-type">ID Type</Label>
              <select id="identity-type" name="identity_type" value={form.identity_type || ""} onChange={change} className={selectClass}>
                <option value="">Select ID type</option>{documentTypes.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </div>
            <Field label="ID Number (last 4 characters only)" name="identity_suffix" value={form.identity_suffix} onChange={change} maxLength={4} pattern="[A-Za-z0-9]{0,4}" />
            <div className="space-y-2">
              <Label htmlFor="identity-file">Government ID or Sample PDF</Label>
              <Input id="identity-file" type="file" accept=".pdf,.png,.jpg,.jpeg,application/pdf,image/png,image/jpeg" onChange={event => upload("identity", event)} />
            </div>
            <p className="text-sm text-gray-600">Use a sample PDF for testing. An admin reviews government ID proof before your listing can go live.</p>
          </>}
        </section>
        <div className="space-y-2">
          <Label htmlFor="photo">Profile Picture</Label>
          <Input id="photo" type="file" accept="image/png,image/jpeg" onChange={event => upload("photo", event)} />
        </div>
        <section className="space-y-4">
          <h2 className="font-semibold text-gray-900">Experience</h2>
          <Field label="Years of Experience" name="experience_years" value={form.experience_years} onChange={change} type="number" min={0} max={80} step={1} />
          <div className="space-y-2">
            <Label htmlFor="certificate">Experience Certificate</Label>
            <Input id="certificate" type="file" accept=".pdf,.png,.jpg,.jpeg,application/pdf,image/png,image/jpeg" onChange={event => upload("certificate", event)} />
          </div>
        </section>
        <fieldset className="space-y-4">
          <legend className="font-semibold text-gray-900">Pricing Model</legend>
          <div className="flex flex-wrap gap-6">
            {[["hourly", "Hourly Rate"], ["fixed", "Fixed Amount"]].map(([value, label]) => <label key={value} className="flex items-center gap-2 text-sm">
              <input type="radio" name="payment_type" value={value} checked={form.payment_type === value} onChange={change} />{label}
            </label>)}
          </div>
          <Field label={form.payment_type === "hourly" ? "Rate per hour (₹)" : "Base Package Price (₹)"}
            name="budget" value={form.budget} onChange={change} type="number" min={1} max={1000000} step={1} required />
          {form.payment_type === "hourly" && <div className="space-y-2">
            <Label htmlFor="minimum-booking">Minimum Booking</Label>
            <select id="minimum-booking" name="minimum_booking" value={form.minimum_booking || ""} onChange={change} className={selectClass} required>
              <option value="">Select minimum booking</option><option value="1">1 Hour</option><option value="2">2 Hours</option><option value="half">Half Day</option>
            </select>
          </div>}
        </fieldset>
        <Checkboxes label="Languages Spoken" values={languages} selected={form.languages} onChange={value => toggle("languages", value)} />
        <div className="space-y-2">
          <Label htmlFor="description">Service Description <span className="text-red-500">*</span></Label>
          <Textarea id="description" name="description" value={form.description || ""} onChange={change} required maxLength={2000} rows={5} />
        </div>
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" checked={form.background_consent} onChange={event => update("background_consent", event.target.checked)} />
          I consent to staff reviewing the attached verification documents.
        </label>
        <p className="text-sm text-gray-600">Attachments stay private. Each file can be up to 5 MB.</p>
        {error && <p role="alert" className="text-sm font-semibold text-red-600">{error}</p>}
        <div className="flex flex-col sm:flex-row gap-4 pt-4">
          <Button type="button" variant="outline" onClick={() => navigate("/account")}>Cancel</Button>
          <Button type="submit" disabled={saving || !verification} className="sm:flex-1 bg-gradient-to-r from-blue-600 to-blue-700">
            {saving ? "Submitting…" : "Submit Service for Review"}
          </Button>
        </div>
      </form>
      <div className="mt-8 bg-blue-50 rounded-xl p-6">
        <h2 className="font-semibold text-gray-900">What happens next?</h2>
        <p className="text-sm text-gray-700 mt-2">Track your service in My Service Posts. Once approved, it will appear in the live catalogue automatically.</p>
        {canViewServicePosts && <Link className="inline-block text-blue-700 font-semibold mt-3" to="/job-submissions">My Service Posts</Link>}
      </div>
    </WorkflowPage>
  );
}
