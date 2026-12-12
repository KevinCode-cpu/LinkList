import json
import os
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from fastapi.testclient import TestClient


class OriginalContractTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.temp = tempfile.TemporaryDirectory()
        cls.env = patch.dict(os.environ, {
            "DATABASE_URL": "sqlite:///" + (Path(cls.temp.name) / "test.db").as_posix(),
            "JWT_SECRET": "local-test-only-key",
            "LINKLIST_ADMIN_EMAIL": "verification-admin@example.com",
        })
        cls.env.start()
        from app.core.database import SessionLocal, engine
        from app.main import app
        from app.models.provider_profile import ProviderProfile
        from app.models.service import Service

        cls.engine = engine
        cls.client = TestClient(app)
        cls.client.__enter__()
        with SessionLocal() as db:
            db.add(ProviderProfile(user_id=cls.account("Provider", "provider", "+12025550101")["user_id"],
                                   business_name="Staging Plumbing", whatsapp="+12025550102"))
            cls.provider = cls.login("Provider")
            cls.customer = cls.account("Customer", "customer", "+12025550103")
            service = Service(provider_id=cls.provider["user_id"], title="Fix pipes", category="Plumbing",
                              district="Ranchi", hourly_rate=600, average_rating=5.0, total_reviews=2)
            db.add(service)
            db.commit()
            cls.service_id = service.id

    @classmethod
    def tearDownClass(cls):
        cls.client.__exit__(None, None, None)
        cls.engine.dispose()
        cls.env.stop()
        cls.temp.cleanup()

    @classmethod
    def login(cls, name):
        response = cls.client.post("/auth/login", json={
            "email": name.lower() + "@example.com", "password": "original-contract-password",
        })
        response.raise_for_status()
        return response.json()

    @classmethod
    def account(cls, name, role, phone):
        response = cls.client.post("/auth/register", json={
            "full_name": name, "email": name.lower() + "@example.com", "phone": phone,
            "password": "original-contract-password", "role": role,
        })
        response.raise_for_status()
        return cls.login(name)

    def auth(self, account):
        return {"Authorization": "Bearer " + account["access_token"]}

    def admin(self):
        claims = {"email": "verification-admin@example.com", "email_verified": True, "name": "Reviewer",
                  "firebase": {"sign_in_provider": "google.com"}}
        with patch("app.api.auth.google_app", return_value=object()), patch(
            "app.api.auth.firebase_auth.verify_id_token", return_value=claims,
        ):
            return self.auth(self.client.post("/auth/google", json={"id_token": "isolated-admin-fixture"}).json())

    def test_one_bearer_token_works_across_original_pages(self):
        self.assertEqual(set(self.customer), {"access_token", "token_type", "role", "name", "user_id"})
        for route in ("/profile/me", "/dashboard/customer", "/profile/me", "/callbacks/my-requests"):
            result = self.client.get(route, headers=self.auth(self.customer))
            self.assertEqual(result.status_code, 200, result.text)
        self.assertEqual(self.client.get("/profile/me").status_code, 401)

    def test_post_job_accepts_original_form_fields(self):
        response = self.client.post("/jobs/post", params={"customer_id": self.provider["user_id"]},
            headers=self.auth(self.customer), json={
                "title": "Fix the sink", "category": "Plumbing", "description": "The kitchen sink is leaking",
                "paymentType": "fixed", "fixedPrice": "600", "pinCode": "834001",
            })
        self.assertEqual(response.status_code, 200, response.text)
        from app.core.database import SessionLocal
        from app.models.job import Job
        with SessionLocal() as db:
            job = db.get(Job, response.json()["id"])
            self.assertEqual((job.customer_id, job.budget, job.pin_code), (self.customer["user_id"], 600, "834001"))

    def test_nearby_match_filters_by_district_and_price_without_contact_details(self):
        params = {"category": "plumber", "district": "ranchi", "max_hourly_rate": 650}
        response = self.client.get("/providers/match", params=params)
        self.assertEqual(response.status_code, 200, response.text)
        self.assertEqual([row["service_id"] for row in response.json()], [self.service_id])
        self.assertNotIn("phone", response.json()[0])
        self.assertEqual(self.client.get("/providers/match", params={**params, "max_hourly_rate": 500}).json(), [])
        self.assertEqual(self.client.get("/providers/match", params={**params, "district": "Dhanbad"}).json(), [])

    def test_job_owner_can_assign_a_provider(self):
        customer = self.auth(self.customer)
        provider = self.auth(self.provider)
        posted = self.client.post("/jobs/post", headers=customer, json={
            "title": "Fix a kitchen tap", "category": "Plumbing", "description": "Replace tap", "budget": 900,
        })
        self.assertEqual(posted.status_code, 200, posted.text)
        job_id = posted.json()["id"]
        self.assertEqual(self.client.get("/jobs/board", headers=customer).status_code, 403)
        self.assertNotIn(job_id, [job["id"] for job in self.client.get("/jobs/board", headers=provider).json()])
        response = self.client.put(f"/admin/job-postings/{posted.json()['submission_id']}",
                                   headers=self.admin(), json={"decision": "approve"})
        self.assertEqual(response.status_code, 200, response.text)
        self.assertEqual(next(job for job in self.client.get("/jobs/board", headers=provider).json() if job["id"] == job_id)["status"], "open")
        self.assertNotIn("address", self.client.get("/jobs/board", headers=provider).json()[0])
        applied = self.client.post("/applications/apply", headers=provider, params={
            "job_id": job_id, "provider_id": self.provider["user_id"],
        }, json={"proposed_price": 800, "message": "Available today"})
        self.assertEqual(applied.status_code, 200, applied.text)
        self.assertEqual(self.client.get(f"/jobs/{job_id}/applications", headers=provider).status_code, 404)
        applications = self.client.get(f"/jobs/{job_id}/applications", headers=customer).json()
        application_id = applications[0]["id"]
        accepted = self.client.post("/applications/accept", headers=customer, params={"application_id": application_id})
        self.assertEqual(accepted.status_code, 200, accepted.text)
        owned_job = next(job for job in self.client.get("/jobs/my-bookings", headers=customer).json() if job["id"] == job_id)
        self.assertEqual((owned_job["status"], owned_job["provider_id"]), ("assigned", self.provider["user_id"]))
        self.assertEqual(self.client.get(f"/jobs/{job_id}/applications", headers=customer).json()[0]["status"], "accepted")

    def test_full_posting_tracks_pending_review_and_protects_documents(self):
        customer = self.auth(self.customer)
        provider = self.auth(self.provider)
        admin = self.admin()
        details = {"title": "Replace a set of pipes", "category": "Plumbing", "description": "Repair kitchen pipes",
                   "locality": "Lalpur", "landmark": "Test landmark", "sub_district": "Ranchi Sadar",
                   "district": "Ranchi", "state": "Jharkhand", "pin_code": "834001",
                   "payment_type": "hourly", "budget": 600, "minimum_booking": "2", "experience_years": 3,
                   "availability": ["Mon", "Thu"], "languages": ["Hindi", "English"], "identity_type": "sample",
                   "background_consent": True}
        pdf = b"%PDF-1.4\n% Synthetic attachment\n%%EOF\n"
        png = bytes.fromhex("89504e470d0a1a0a0000000d4948445200000001000000010804000000b51c0c02"
                            "0000000b4944415478da6364f80f00010501012718e3660000000049454e44ae426082")
        uploaded = [("identity", ("sample.pdf", pdf, "application/pdf")),
                    ("photo", ("profile.png", png, "image/png")),
                    ("certificate", ("certificate.pdf", pdf, "application/pdf"))]
        submission_headers = {**customer, "Idempotency-Key": "695f9984-6895-4f5c-9b78-ebbe7f0fbdf9"}
        created = self.client.post("/jobs/submissions", headers=submission_headers, data={"details": json.dumps(details)}, files=uploaded)
        self.assertEqual(created.status_code, 201, created.text)
        submitted = created.json()
        self.assertEqual(submitted["status"], "pending_review")
        self.assertEqual(submitted["details"]["availability"], details["availability"])
        submission_id, job_id = submitted["id"], submitted["job_id"]
        retry = self.client.post("/jobs/submissions", headers=submission_headers, data={"details": json.dumps(details)}, files=uploaded)
        self.assertEqual(retry.json()["id"], submission_id)
        status_path = f"/jobs/submissions/{submission_id}"
        self.assertEqual(self.client.get(status_path, headers=provider).status_code, 404)
        self.assertEqual(self.client.get(status_path, headers=customer).json()["details"]["languages"], details["languages"])
        self.assertIn(submission_id, [row["posting_id"] for row in self.client.get(
            "/admin/job-postings", headers=admin, params={"status": "pending_review"}).json()])
        proof_path = f"/admin/job-postings/{submission_id}/files/identity"
        self.assertEqual(self.client.get(proof_path, headers=provider).status_code, 403)
        file = self.client.get(proof_path, headers=admin)
        self.assertEqual(file.content, pdf)
        self.assertTrue(file.headers["Content-Disposition"].startswith("attachment;"))
        self.assertNotIn(job_id, [row["id"] for row in self.client.get("/jobs/board", headers=provider).json()])
        decision = self.client.put(f"/admin/job-postings/{submission_id}", headers=admin, json={"decision": "approve"})
        self.assertEqual(decision.status_code, 200, decision.text)
        self.assertEqual(self.client.get(proof_path, headers=admin).status_code, 404)
        self.assertEqual(self.client.get(status_path, headers=customer).json()["status"], "open")
        owner_job = next(row for row in self.client.get("/jobs/my-bookings", headers=customer).json() if row["id"] == job_id)
        self.assertEqual((owner_job["status"], owner_job["submission_id"]), ("open", submission_id))
        self.assertEqual(self.client.get("/jobs/board", headers=customer).status_code, 403)
        visible = next(row for row in self.client.get("/jobs/board", headers=provider).json() if row["id"] == job_id)
        self.assertEqual(visible["status"], "open")
        self.assertEqual(visible["requirements"]["minimum_booking"], "2")
        self.assertNotIn("landmark", visible["requirements"])
        self.assertNotIn("identity_type", visible["requirements"])

        invalid = self.client.post("/jobs/submissions", headers=customer,
                                   data={"details": json.dumps({**details, "identity_suffix": "12345678"})}, files=uploaded)
        self.assertEqual(invalid.status_code, 422)
        denied = self.client.post("/jobs/submissions", headers=customer,
                                  data={"details": json.dumps({**details, "background_consent": False})}, files=uploaded)
        self.assertEqual(denied.status_code, 422)

    def test_provider_submits_same_form_then_publishes_saved_listing(self):
        provider = self.account("RestoredProvider", "provider", "+919000000091")
        headers = self.auth(provider)
        admin = self.admin()
        details = {"title": "Plumbing and drain support", "category": "plumber", "description": "Leak repair",
                   "locality": "Lalpur", "sub_district": "Ranchi Sadar", "district": "Ranchi", "state": "Jharkhand",
                   "pin_code": "834001", "payment_type": "fixed", "budget": 750, "experience_years": 8,
                   "availability": ["Wed", "Fri"], "languages": ["Hindi", "Bengali"], "identity_type": "sample",
                   "service_radius_km": 23, "workday_start": "09:00", "workday_end": "16:30",
                   "response_time_minutes": 45, "emergency_service": False,
                   "background_consent": True}
        pdf = b"%PDF-1.4\n% Synthetic proof\n%%EOF\n"
        upload = "/jobs/submissions"
        draft = self.client.post(upload, headers=headers, data={"details": json.dumps(details)},
                                 files={"identity": ("sample.pdf", pdf, "application/pdf")}).json()
        self.assertEqual(draft["status"], "pending_verification")
        publish = f"{upload}/{draft['id']}/publish"
        self.assertEqual(self.client.post(publish, headers=headers).status_code, 403)
        queue = "/admin/verifications"
        provider_id = provider["user_id"]
        pending = next(row for row in self.client.get(queue, headers=admin).json() if row["provider_id"] == provider_id)
        self.assertEqual(pending["document_type"], "sample")
        decision = f"{queue}/{provider_id}"
        self.assertEqual(self.client.put(decision, json={"status": "approved", "revision": pending["revision"]},
                                         headers=admin).status_code, 422)
        actual = self.client.post(upload, headers=headers, data={"details": json.dumps({**details, "identity_type": "pan"})},
                                  files={"identity": ("proof.pdf", pdf, "application/pdf"),
                                         "certificate": ("certificate.pdf", pdf, "application/pdf")})
        self.assertEqual(actual.status_code, 201, actual.text)
        row = next(item for item in self.client.get(queue, headers=admin).json() if item["provider_id"] == provider_id)
        support, = row["supporting_files"]
        attachment = f"{decision}/supporting/{support['posting_id']}/{support['kind']}"
        self.assertEqual(self.client.get(attachment, headers=admin, params={"revision": row["revision"]}).content, pdf)
        self.assertEqual(self.client.put(decision, json={"status": "approved", "revision": row["revision"]}, headers=admin).status_code, 200)
        self.assertEqual(self.client.get(f"{upload}/{draft['id']}", headers=headers).json()["status"], "ready_to_publish")
        self.assertEqual(self.client.put("/provider-profile/me", headers=headers, json={
            "business_name": "Tap Services", "about": "Repairs", "experience_years": 8, "phone": "+919000000091",
        }).status_code, 200)
        published = self.client.post(publish, headers=headers)
        self.assertEqual(published.status_code, 200, published.text)
        self.assertEqual(self.client.post(publish, headers=headers).json(), published.json())
        public = self.client.get(f"/public/service/{published.json()['service_id']}").json()
        self.assertEqual(public["details"]["availability"], details["availability"])
        self.assertEqual(public["details"]["languages"], details["languages"])
        for field in ("service_radius_km", "workday_start", "workday_end", "response_time_minutes", "emergency_service"):
            self.assertEqual(public["details"][field], details[field])
        result = self.client.get("/providers/listings/home-daily-life", params={"service_key": "plumber"}).json()
        self.assertTrue(any(card["service_id"] == published.json()["service_id"] for card in result))
        self.assertNotIn("identity_type", public["details"])

    def test_example_and_real_provider_with_same_id_can_be_saved_independently(self):
        from app.core.database import SessionLocal
        from app.models.demo_provider import DemoProvider

        provider_id = self.provider["user_id"]
        with SessionLocal() as db:
            db.add(DemoProvider(id=provider_id, business_name="Example Plumbing (Demo)", category="home-daily-life",
                                service_key="plumber", whatsapp="private-fixture"))
            db.commit()

        saved = "/saved-providers"
        headers = self.auth(self.customer)
        self.assertEqual(self.client.get(saved + "/").status_code, 401)
        for kind in ("provider", "example", "example"):
            response = self.client.post(saved + "/save", headers=headers, params={"provider_id": provider_id, "kind": kind})
            self.assertEqual(response.json(), {"saved": True})
        rows = self.client.get(saved + "/", headers=headers).json()
        self.assertEqual([row["kind"] for row in rows], ["example", "provider"])
        self.assertEqual(rows[0]["business_name"], "Example Plumbing")
        example = self.client.get(f"/demo-providers/detail/{provider_id}").json()
        self.assertEqual(example["business_name"], "Example Plumbing")
        self.assertIsNone(example["whatsapp"])
        self.client.delete(f"{saved}/{provider_id}", headers=headers, params={"kind": "example"}).raise_for_status()
        self.assertEqual(self.client.get(f"{saved}/check/{provider_id}", headers=headers).json(), {"saved": True})
        self.assertEqual(self.client.get(f"{saved}/check/{provider_id}", headers=headers, params={"kind": "example"}).json(), {"saved": False})

    def test_callback_discloses_only_the_accepted_contact(self):
        path = "/public/service/" + str(self.service_id)
        provider_id = self.provider["user_id"]
        public = self.client.get(path).json()
        self.assertEqual(public["title"], "Fix pipes")
        self.assertNotIn("password_hash", public["provider"])
        self.assertIsNone(public["profile"]["whatsapp"])
        customer = self.auth(self.customer)
        provider = self.auth(self.provider)
        other_customer = self.auth(self.account("OtherCustomer", "customer", "+12025550104"))
        other_provider = self.auth(self.account("OtherProvider", "provider", "+12025550105"))

        listings = self.client.get("/providers/listings/home-daily-life", params={"service_key": "plumber"})
        self.assertEqual(listings.status_code, 200, listings.text)
        self.assertEqual([item["id"] for item in listings.json()], [provider_id])
        self.assertNotIn("+12025550101", listings.text)
        self.assertNotIn("+12025550102", listings.text)
        self.assertIsNone(self.client.get(f"/providers/{provider_id}").json()["profile"]["whatsapp"])

        params = {"provider_id": provider_id, "requested_time": "Now"}
        for headers in (customer, customer, other_customer):
            created = self.client.post("/callbacks/create", headers=headers, params=params)
            self.assertEqual(created.status_code, 200, created.text)
            self.assertNotIn("+12025550101", created.text)
        self.assertEqual(self.client.get("/callbacks/provider", headers=customer).status_code, 403)
        self.assertEqual(self.client.get("/callbacks/provider", headers=other_provider).json(), [])
        incoming = self.client.get("/callbacks/provider", headers=provider)
        self.assertEqual(len(incoming.json()), 2)
        self.assertEqual(incoming.headers["Cache-Control"], "private, no-store")
        self.assertNotIn("+12025550103", incoming.text)
        self.assertEqual({item["customer_name"] for item in incoming.json()}, {"Customer", "OtherCustomer"})

        pending_response = self.client.get("/callbacks/my-requests", headers=customer)
        self.assertEqual(pending_response.headers["Cache-Control"], "private, no-store")
        pending, = pending_response.json()
        self.assertIsNone(pending["phone"])
        self.assertIsNone(self.client.get(path, headers=customer).json()["profile"]["whatsapp"])
        accept = "/callbacks/accept/" + str(pending["id"])
        for headers in (customer, other_provider):
            self.assertEqual(self.client.put(accept, headers=headers).status_code, 404)
        self.assertEqual(self.client.put(accept).status_code, 401)
        self.assertEqual(self.client.put(accept, headers=provider).status_code, 200)
        self.assertEqual(self.client.put(accept, headers=provider).status_code, 200)
        self.assertEqual(self.client.put(f"/callbacks/reject/{pending['id']}", headers=provider).status_code, 409)
        accepted = self.client.get("/callbacks/my-requests", headers=customer).json()[0]
        self.assertEqual(accepted["phone"], "+12025550101")
        service = self.client.get(path, headers=customer)
        self.assertEqual(service.headers["Cache-Control"], "private, no-store")
        self.assertEqual(service.json()["profile"]["whatsapp"], "+12025550101")
        self.assertIsNone(self.client.get(path).json()["profile"]["whatsapp"])
        self.assertIsNone(self.client.get(path, headers=other_customer).json()["profile"]["whatsapp"])
        other_request, = self.client.get("/callbacks/my-requests", headers=other_customer).json()
        self.assertIsNone(other_request["phone"])
        self.assertEqual(self.client.put(f"/callbacks/reject/{other_request['id']}", headers=provider).status_code, 200)
        rejected, = self.client.get("/callbacks/my-requests", headers=other_customer).json()
        self.assertEqual(rejected["status"], "rejected")
        self.assertIsNone(rejected["phone"])
        self.assertIsNone(self.client.get(path, headers=other_customer).json()["profile"]["whatsapp"])

    def test_callback_requires_a_contact_before_acceptance(self):
        from app.core.database import SessionLocal
        from app.models.provider_profile import ProviderProfile

        provider = self.account("ProfileContactProvider", "provider", "")
        provider_id = provider["user_id"]
        customer = self.auth(self.account("ProfileContactCustomer", "customer", ""))
        created = self.client.post("/callbacks/create", headers=customer, params={
            "provider_id": provider_id, "requested_time": "Tomorrow Morning",
        })
        self.assertEqual(created.status_code, 200)
        pending, = self.client.get("/callbacks/my-requests", headers=customer).json()
        accept = f"/callbacks/accept/{pending['id']}"
        self.assertEqual(self.client.put(accept, headers=self.auth(provider)).status_code, 409)
        self.assertIsNone(self.client.get("/callbacks/my-requests", headers=customer).json()[0]["phone"])
        with SessionLocal() as db:
            db.add(ProviderProfile(user_id=provider_id, business_name="Profile Contact", whatsapp=" +12025550107 "))
            db.commit()
        self.assertEqual(self.client.put(accept, headers=self.auth(provider)).status_code, 200)
        self.assertEqual(self.client.get("/callbacks/my-requests", headers=customer).json()[0]["phone"], "+12025550107")

    def test_provider_onboarding_and_publishing(self):
        contact = "+919000000031"
        provider = self.account("NewProvider", "provider", "")
        headers = self.auth(provider)
        self.assertEqual(provider["role"], "provider")
        self.assertIsNone(self.client.get("/provider-profile/me", headers=headers).json()["profile"])
        profile = {"business_name": "Cool Air Services", "about": "Air conditioner repairs", "experience_years": 4,
                   "languages": "Hindi, English", "phone": contact}
        listing = {"title": "Air conditioning repair", "description": "Inspect and repair home AC units",
                   "category": "ac-repair", "payment_type": "fixed", "fixed_price": 1200,
                   "locality": "Lalpur", "district": "Ranchi", "state": "Jharkhand", "pin_code": "834001",
                   "experience_years": 4}
        customer = self.auth(self.customer)
        self.assertEqual(self.client.put("/provider-profile/me", json=profile, headers=customer).status_code, 403)
        self.assertEqual(self.client.post("/services/create", json=listing, headers=customer).status_code, 403)
        self.assertEqual(self.client.post("/services/create", json=listing, headers=headers).status_code, 403)

        owner_email = "reviewer@example.com"
        password_session = self.auth(self.account("Reviewer", "customer", ""))
        claims = {"email": owner_email, "email_verified": True, "name": "Reviewer", "firebase": {"sign_in_provider": "google.com"}}
        pdf = b"%PDF-1.4\n% Synthetic test document\n%%EOF\n"
        upload = "/verification/submit"
        queue = "/admin/verifications"
        review = f"{queue}/{provider['user_id']}"
        with patch.dict(os.environ, {"LINKLIST_ADMIN_EMAIL": owner_email}), patch(
            "app.api.auth.google_app", return_value=object(),
        ), patch("app.api.auth.firebase_auth.verify_id_token", return_value=claims):
            self.assertEqual(self.client.get(queue, headers=password_session).status_code, 403)
            self.assertEqual(self.client.get(queue, headers=headers).status_code, 403)
            admin = self.auth(self.client.post("/auth/google", json={"id_token": "isolated-fixture"}).json())
            pdf_headers = {**headers, "Content-Type": "application/pdf"}
            invalid = self.client.post(upload, params={"document_type": "sample"}, content=b"bad", headers=pdf_headers)
            self.assertEqual(invalid.status_code, 422)
            sample = self.client.post(upload, params={"document_type": "sample"}, content=pdf, headers=pdf_headers)
            self.assertEqual(sample.status_code, 202, sample.text)
            sample_revision = sample.json()["revision"]
            self.assertEqual(self.client.get(queue, headers=admin).json()[0]["status"], "pending")
            document = f"{review}/document"
            self.assertEqual(self.client.get(document, params={"revision": sample_revision}, headers=headers).status_code, 403)
            self.assertEqual(self.client.get(document, params={"revision": sample_revision}, headers=admin).content, pdf)
            self.assertEqual(self.client.put(review, json={"status": "approved", "revision": sample_revision}, headers=admin).status_code, 422)
            self.assertEqual(self.client.post("/services/create", json=listing, headers=headers).status_code, 403)

            real = self.client.post(upload, params={"document_type": "government_id"}, content=pdf, headers=pdf_headers)
            self.assertEqual(real.status_code, 202, real.text)
            revision = real.json()["revision"]
            self.assertEqual(self.client.put(review, json={"status": "approved", "revision": sample_revision}, headers=admin).status_code, 409)
            self.assertEqual(self.client.put(review, json={"status": "approved", "revision": revision}, headers=admin).status_code, 200)
            self.assertEqual(self.client.get(document, params={"revision": revision}, headers=admin).status_code, 404)
            self.assertEqual(self.client.get("/verification/me", headers=headers).json()["status"], "approved")
            self.assertEqual(self.client.post("/services/create", json=listing, headers=headers).status_code, 409)

        saved = self.client.put("/provider-profile/me", json=profile, headers=headers)
        self.assertEqual(saved.status_code, 200, saved.text)
        self.assertEqual(saved.headers["Cache-Control"], "private, no-store")
        self.assertEqual(saved.json()["phone"], contact)
        self.assertTrue(saved.json()["profile"]["is_verified"])
        profile["about"] = "Repair and maintain home AC units"
        updated = self.client.put("/provider-profile/me", json=profile, headers=headers)
        self.assertEqual(updated.json()["profile"]["id"], saved.json()["profile"]["id"])
        self.assertEqual(updated.json()["profile"]["about"], profile["about"])

        owned = "/services/provider-dashboard"
        self.assertEqual(self.client.get(owned).status_code, 401)
        self.assertEqual(self.client.get(owned, headers=customer).status_code, 403)
        self.assertEqual(self.client.get(owned, params={"provider_id": self.provider["user_id"]}, headers=headers).status_code, 403)
        self.assertEqual(self.client.post("/services/create", json={**listing, "category": "missing"}, headers=headers).status_code, 422)
        self.assertEqual(self.client.post("/services/create", json={**listing, "fixed_price": 0}, headers=headers).status_code, 422)
        self.assertEqual(self.client.post("/services/create", json={**listing, "hourly_rate": 500}, headers=headers).status_code, 422)
        created = self.client.post("/services/create", json=listing, headers=headers)
        self.assertEqual(created.status_code, 200, created.text)
        service_id = created.json()["id"]
        self.assertEqual(self.client.post("/services/create", json=listing, headers=headers).json()["id"], service_id)
        self.assertEqual(self.client.get(owned, headers=headers).json()["total_services"], 1)

        category = self.client.get("/providers/listings/home-daily-life", params={"service_key": "ac-repair"})
        item, = [row for row in category.json() if row["service_id"] == service_id]
        self.assertEqual((item["business_name"], item["base_price"]), (profile["business_name"], 1200))
        self.assertNotIn(contact, category.text)
        public = self.client.get(f"/public/service/{service_id}")
        self.assertEqual(public.json()["service"]["provider_id"], provider["user_id"])
        self.assertEqual(public.json()["service"]["description"], listing["description"])
        self.assertIsNone(public.json()["profile"]["whatsapp"])
        self.assertNotIn(contact, public.text)

    def test_google_signup_role_is_only_used_for_new_accounts(self):
        claims = {"email": "google-role@example.com", "email_verified": True, "name": "Google Provider",
                  "firebase": {"sign_in_provider": "google.com"}}
        with patch("app.api.auth.google_app", return_value=object()), patch(
            "app.api.auth.firebase_auth.verify_id_token", return_value=claims
        ):
            created = self.client.post("/auth/google", json={"id_token": "local-fixture", "role": "provider"})
            signed_in = self.client.post("/auth/google", json={"id_token": "local-fixture"})
            self.assertEqual(created.status_code, 200, created.text)
            self.assertEqual(created.json()["role"], "provider")
            self.assertEqual(signed_in.json()["role"], "provider")
