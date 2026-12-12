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
