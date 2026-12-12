import React, { useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import WorkflowPage, { apiError, selectClass } from "../components/WorkflowPage";
import { postJob } from "../api/jobs";
import { allServices, categories } from "../data/categoriesData";

export default function PostJobPage() {
  const navigate = useNavigate();
  const [form, setForm] = useState({ payment_type: "fixed" });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const role = localStorage.getItem("user_role");
  if (role === "provider") return <Navigate to="/provider-verification" replace />;

  function change(event) {
    const { name, value } = event.target;
    setForm(previous => ({ ...previous, [name]: value }));
    setError("");
  }

  async function submit(event) {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    setError("");
    try {
      await postJob({ ...form, budget: Number(form.budget) });
      navigate("/jobs-board", { replace: true, state: { posted: true } });
    } catch (err) {
      setError(apiError(err, "Check your job details and try again."));
    } finally {
      setSaving(false);
    }
  }

  return (
    <WorkflowPage title="Post a Job" description="Share your requirements and get responses from local professionals." backTo="/" backLabel="Back to Home">
      <form className="bg-white rounded-2xl shadow-lg p-6 sm:p-8 space-y-6" onSubmit={submit}>
        <div className="space-y-2">
          <Label htmlFor="title">Job Title</Label>
          <Input id="title" name="title" value={form.title || ""} onChange={change} required maxLength={150} placeholder="What do you need help with?" />
        </div>
        <div className="space-y-2">
          <Label htmlFor="category">Service Category</Label>
          <select id="category" name="category" value={form.category || ""} onChange={change} className={selectClass} required>
            <option value="">Choose a service</option>
            {categories.map(group => <optgroup key={group.id} label={group.name}>
              {allServices.filter(service => service.categoryId === group.id).map(service => <option key={service.id} value={service.name}>{service.name}</option>)}
            </optgroup>)}
          </select>
        </div>
        <div className="space-y-2">
          <Label htmlFor="description">Description</Label>
          <Textarea id="description" name="description" value={form.description || ""} onChange={change} required maxLength={3000} />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          {[['Locality', 'locality'], ['District', 'district'], ['State', 'state'], ['PIN Code', 'pin_code']].map(([label, field]) => (
            <div className="space-y-2" key={field}>
              <Label htmlFor={field}>{label}</Label>
              <Input id={field} name={field} value={form[field] || ""} onChange={change} required maxLength={field === "pin_code" ? 6 : 100}
                inputMode={field === "pin_code" ? "numeric" : undefined} pattern={field === "pin_code" ? "[0-9]{6}" : undefined} />
            </div>
          ))}
          <div className="space-y-2">
            <Label htmlFor="payment-type">Pricing Model</Label>
            <select id="payment-type" name="payment_type" value={form.payment_type} onChange={change} className={selectClass}>
              <option value="fixed">Fixed Price</option><option value="hourly">Hourly</option>
            </select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="budget">{form.payment_type === "hourly" ? "Hourly Budget (₹)" : "Budget (₹)"}</Label>
            <Input id="budget" name="budget" type="number" min="1" max="10000000" step="1" value={form.budget || ""} onChange={change} required />
          </div>
        </div>
        {error && <p role="alert" className="text-red-600">{error}</p>}
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" disabled={saving}>{saving ? "Posting…" : "Post Job"}</Button>
          <Link className="text-sm text-gray-600 hover:text-blue-700" to="/jobs-board">My Jobs</Link>
        </div>
      </form>
    </WorkflowPage>
  );
}
