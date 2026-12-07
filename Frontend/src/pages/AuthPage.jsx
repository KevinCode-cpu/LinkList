import React, { useState } from "react";
import { Link, Navigate, useNavigate, useSearchParams } from "react-router-dom";
import API, { errorMessage } from "../api/api";
import { afterLogin, useAuth } from "../auth";
import { getGoogleIdToken, googleEnabled } from "../firebase";
import { button, Field, Loading, Notice, panel, secondary } from "../components/Marketplace";

export default function AuthPage({ signup = false }) {
  const { user, loading, signIn } = useAuth();
  const navigate = useNavigate();
  const [search] = useSearchParams();
  const next = search.get("next");
  const [role, setRole] = useState(() => search.get("role") === "provider" ? "provider" : "customer");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  if (loading) return <Loading>Checking your session…</Loading>;
  if (user) return <Navigate replace to={afterLogin(user, next)} />;

  async function run(action) {
    setBusy(true);
    setError("");
    try {
      const account = await action();
      navigate(afterLogin(account, next), { replace: true });
    } catch (error) {
      setError(errorMessage(error, error.code?.startsWith("auth/") ? "Google sign-in could not be completed." : "Could not continue. Try again."));
    } finally {
      setBusy(false);
    }
  }

  async function submit(event) {
    event.preventDefault();
    const { email, password, full_name, phone } = Object.fromEntries(new FormData(event.currentTarget));
    await run(async () => {
      if (signup) await API.post("/auth/register", { email, password, full_name, phone: phone.trim() || null, role });
      return signIn({ email, password });
    });
  }

  const alternate = signup ? "/login" : "/signup";
  return <div className="mx-auto max-w-lg px-4 py-12">
    <div className={panel + " space-y-5"}>
      <h1 className="text-3xl font-bold text-slate-900">{signup ? "Create your LinkList account" : "Sign in to LinkList"}</h1>
      <Notice error={error} />
      <form onSubmit={submit} className="space-y-4">
        {signup && <>
          <Field label="Account type" as="select" value={role} onChange={(event) => setRole(event.target.value)}>
            <option value="customer">Find a local professional</option>
            <option value="provider">Offer local services</option>
          </Field>
          <Field label="Full name" name="full_name" autoComplete="name" minLength={2} maxLength={100} required />
          <Field label={role === "provider" ? "Callback phone number" : "Phone number (optional)"} type="tel" name="phone" autoComplete="tel" />
        </>}
        <Field label="Email address" name="email" type="email" autoComplete="email" maxLength={254} required />
        <Field label="Password" name="password" type="password" autoComplete={signup ? "new-password" : "current-password"}
          minLength={signup ? 10 : 1} maxLength={256} required />
        <button className={button + " w-full"} disabled={busy}>{busy ? "Please wait…" : signup ? "Create account" : "Sign in"}</button>
      </form>
      {googleEnabled && <button type="button" className={secondary + " w-full"} disabled={busy}
        onClick={() => run(async () => signIn({ id_token: await getGoogleIdToken(), role }, "google"))}>Continue with Google</button>}
      <p className="text-slate-600">{signup ? "Already have an account? " : "New to LinkList? "}
        <Link className="font-semibold text-blue-700 underline" to={alternate + (next ? "?next=" + encodeURIComponent(next) : "")}>
          {signup ? "Sign in" : "Create an account"}
        </Link>
      </p>
    </div>
  </div>;
}
