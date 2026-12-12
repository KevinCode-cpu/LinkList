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

    def test_nearby_match_filters_by_district_and_price_without_contact_details(self):
        params = {"category": "plumber", "district": "ranchi", "max_hourly_rate": 650}
        response = self.client.get("/providers/match", params=params)
        self.assertEqual(response.status_code, 200, response.text)
        self.assertEqual([row["service_id"] for row in response.json()], [self.service_id])
        self.assertNotIn("phone", response.json()[0])
        self.assertEqual(self.client.get("/providers/match", params={**params, "max_hourly_rate": 500}).json(), [])
        self.assertEqual(self.client.get("/providers/match", params={**params, "district": "Dhanbad"}).json(), [])

    def test_previous_application_flow_is_disabled_and_requests_are_archived(self):
        from app.core.database import SessionLocal
        from app.models.job import Job
        from app.models.posting import Posting

        with SessionLocal() as db:
            job = Job(customer_id=self.customer["user_id"], title="Old request", status="open")
            db.add(job)
            db.flush()
            archived = Posting(owner_id=self.customer["user_id"], kind="customer", job_id=job.id,
                               details={"title": "Old request"})
            db.add(archived)
            db.commit()
            posting_id = archived.id
        headers = self.auth(self.customer)
        for method, path in (("POST", "/jobs/post"), ("GET", "/jobs/board"),
                             ("POST", "/applications/apply"), ("POST", "/applications/accept")):
            self.assertIn(self.client.request(method, path, headers=headers).status_code, (404, 405))
        self.assertIn(self.client.post(f"/jobs/submissions/{posting_id}/publish", headers=headers).status_code, (404, 405))
        row = self.client.get(f"/jobs/submissions/{posting_id}", headers=headers).json()
        self.assertEqual(row["status"], "archived")
        self.assertIsNone(row["service_id"])
        self.assertEqual(self.client.get("/jobs/submissions/eligibility", headers=headers).json(), {"has_service_posts": False})

    def test_customer_posts_services_on_same_account_with_admin_review_and_private_callback(self):
        provider_account = self.account("DualRoleProvider", "customer", "")
        provider_id = provider_account["user_id"]
        owner = self.auth(provider_account)
        admin = self.admin()
        customer = self.auth(self.account("DualRoleCustomer", "provider", ""))
        upload = "/jobs/submissions"
        document = f"/admin/verifications/{provider_id}/document"
        category = "/providers/listings/home-daily-life"
        category_params = {"service_key": "ac-repair"}
        details = {"title": "AC service in Ramgarh", "category": "ac-repair", "description": "Repair home air conditioning units",
                   "business_name": "Ramgarh AC Services", "callback_phone": "+919000000092",
                   "locality": "Main Road", "sub_district": "Ramgarh", "district": "Ramgarh", "state": "Jharkhand",
                   "pin_code": "829122", "payment_type": "hourly", "budget": 600, "minimum_booking": "2",
                   "availability": ["Wed", "Fri"], "languages": ["Hindi", "Bengali"], "identity_type": "pan",
                   "experience_years": 8, "service_radius_km": 23, "workday_start": "09:00", "workday_end": "16:30",
                   "emergency_service": False, "background_consent": True}
        eligibility = "/jobs/submissions/eligibility"
        self.assertEqual(self.client.get(eligibility).status_code, 401)
        self.assertEqual(self.client.get(eligibility, headers=owner).json(), {"has_service_posts": False})
        pdf = b"%PDF-1.4\n% Synthetic proof\n%%EOF\n"
        files = {"identity": ("proof.pdf", pdf, "application/pdf"),
                 "certificate": ("certificate.pdf", pdf, "application/pdf")}
        headers = {**owner, "Idempotency-Key": "695f9984-6895-4f5c-9b78-ebbe7f0fbdf9"}
        invalid = self.client.post(upload, headers=headers, data={"details": json.dumps({**details, "background_consent": False})}, files=files)
        self.assertEqual(invalid.status_code, 422)
        initial = self.client.post(upload, headers=headers, data={"details": json.dumps(details)}, files=files)
        self.assertEqual(initial.status_code, 201, initial.text)
        first = initial.json()
        self.assertEqual(first["status"], "pending_verification")
        self.assertEqual(self.client.get(eligibility, headers=owner).json(), {"has_service_posts": True})
        self.assertEqual(self.client.get(eligibility, headers=customer).json(), {"has_service_posts": False})
        self.assertNotIn("callback_phone", first["details"])
        posting = f"{upload}/{first['id']}"
        self.assertEqual(self.client.post(upload, headers=headers, data={"details": json.dumps(details)}, files=files).json()["id"], first["id"])
        self.assertEqual(self.client.get(posting, headers=customer).status_code, 404)
        self.assertEqual(self.client.get(category, params=category_params).json(), [])
        approve = f"/admin/service-postings/{first['id']}"
        self.assertEqual(self.client.put(approve, headers=owner, json={"decision": "approve"}).status_code, 403)
        self.assertEqual(self.client.put(approve, headers=admin, json={"decision": "approve"}).status_code, 403)
        self.assertEqual(self.client.get("/admin/service-postings", headers=owner).status_code, 403)
        listed = next(item for item in self.client.get("/admin/service-postings", headers=admin).json() if item["id"] == first["id"])
        identity = listed["identity_review"]
        self.assertEqual((identity["provider_id"], identity["matches_listing"]), (provider_id, True))
        self.assertEqual(self.client.get(approve + "/files/certificate", headers=owner).status_code, 403)
        self.assertEqual(self.client.get(approve + "/files/certificate", headers=admin).content, pdf)
        self.assertEqual(self.client.get(posting + "/files/certificate", headers=customer).status_code, 404)
        self.assertEqual(self.client.get(posting + "/files/certificate", headers=owner).content, pdf)

        row = next(item for item in self.client.get("/admin/verifications", headers=admin).json() if item["provider_id"] == provider_id)
        self.assertEqual([offer["id"] for offer in row["offers"]], [first["id"]])
        revision = {"revision": row["revision"]}
        self.assertEqual(identity["revision"], revision["revision"])
        self.assertEqual(self.client.get(document, headers=customer, params=revision).status_code, 403)
        self.assertEqual(self.client.get(document, headers=admin, params=revision).content, pdf)
        result = self.client.put(f"/admin/verifications/{provider_id}", headers=admin,
                                 json={**revision, "status": "approved", "offer_ids": [first["id"]]})
        self.assertEqual(result.status_code, 200, result.text)
        alerts = self.client.get("/notifications", headers=owner).json()
        self.assertEqual({item["kind"] for item in alerts["items"]}, {"service_published", "verification_approved"})
        self.assertEqual(next(item["target_id"] for item in alerts["items"] if item["kind"] == "service_published"), first["id"])
        self.assertEqual(self.client.get(document, headers=admin, params=revision).status_code, 404)
        published = self.client.get(posting, headers=owner).json()
        self.assertEqual(published["status"], "published")
        self.assertEqual(self.login("DualRoleProvider")["role"], "customer")
        card, = self.client.get(category, params=category_params).json()
        self.assertEqual((card["id"], card["service_id"]), (provider_id, published["service_id"]))
        customer_detail = f"/public/service/{card['service_id']}"
        public = self.client.get(customer_detail, headers=customer).json()
        self.assertEqual(public["details"]["service_radius_km"], 23)
        self.assertEqual(public["details"]["languages"], details["languages"])
        self.assertNotIn("identity_type", public["details"])
        self.assertIsNone(public["profile"]["whatsapp"])

        availability = "/provider-profile/availability"
        callback = {"provider_id": provider_id, "requested_time": "Now"}
        self.assertEqual(self.client.patch(availability, headers=owner, params={"available": False}).json(), {"is_available": False})
        self.assertFalse(self.client.get(category, params=category_params).json()[0]["is_available"])
        self.assertEqual(self.client.post("/callbacks/create", headers=customer, params=callback).status_code, 409)
        self.assertEqual(self.client.patch(availability, headers=owner, params={"available": True}).json(), {"is_available": True})
        for _ in range(2):
            request = self.client.post("/callbacks/create", headers=customer, params=callback)
            self.assertEqual(request.status_code, 200, request.text)
        incoming, = self.client.get("/callbacks/provider", headers=owner).json()
        self.assertIsNone(self.client.get("/callbacks/my-requests", headers=customer).json()[0]["phone"])
        for _ in range(2):
            self.assertEqual(self.client.put(f"/callbacks/accept/{incoming['id']}", headers=owner).status_code, 200)
        self.assertEqual([item["kind"] for item in self.client.get("/notifications", headers=owner).json()["items"]]
                         .count("callback_received"), 1)
        accepted, = self.client.get("/notifications", headers=customer).json()["items"]
        self.assertEqual(accepted["kind"], "callback_accepted")
        self.assertNotIn(details["callback_phone"], json.dumps(accepted))
        self.assertEqual(self.client.get(customer_detail, headers=customer).json()["profile"]["whatsapp"], details["callback_phone"])
        self.assertIsNone(self.client.get(customer_detail).json()["profile"]["whatsapp"])

        followup = {**details, "title": "AC filter service", "identity_type": None}
        submitted = self.client.post(upload, headers=owner, files={"details": (None, json.dumps(followup))})
        self.assertEqual(submitted.status_code, 201, submitted.text)
        second = submitted.json()
        self.assertEqual(second["status"], "pending_review")
        self.assertEqual(len(self.client.get(category, params=category_params).json()), 1)
        review = f"/admin/service-postings/{second['id']}"
        for _ in range(2):
            result = self.client.put(review, headers=admin, json={"decision": "approve"})
            self.assertEqual(result.status_code, 200, result.text)
            self.assertEqual(result.json()["status"], "published")
        self.assertEqual(len(self.client.get(category, params=category_params).json()), 2)
        self.assertEqual(self.client.get("/services/provider-dashboard", headers=owner).json()["total_services"], 2)
        declined = self.client.post(upload, headers=owner, files={"details": (None, json.dumps(
            {**followup, "title": "AC installation"}
        ))}).json()
        result = self.client.put(f"/admin/service-postings/{declined['id']}", headers=admin, json={"decision": "decline"})
        self.assertEqual(result.json()["status"], "review_declined")
        alerts = self.client.get("/notifications", headers=owner).json()["items"]
        self.assertEqual([item["target_id"] for item in alerts if item["kind"] == "service_published"], [second["id"], first["id"]])
        self.assertEqual((alerts[0]["kind"], alerts[0]["target_id"]), ("service_declined", declined["id"]))

    def test_notifications_are_private_and_mark_all_preserves_new_arrivals(self):
        owner = self.auth(self.account("NotificationProvider", "provider", ""))
        sender = self.auth(self.account("NotificationSender", "customer", ""))
        stranger = self.auth(self.customer)
        provider = self.login("NotificationProvider")
        notification_path = "/notifications"
        self.assertEqual(self.client.get(notification_path).status_code, 401)
        params = {"provider_id": provider["user_id"], "requested_time": "Tomorrow"}
        self.assertEqual(self.client.post("/callbacks/create", headers=sender, params=params).status_code, 200)
        response = self.client.get(notification_path, headers=owner)
        self.assertEqual(response.headers["cache-control"], "private, no-store")
        first, = response.json()["items"]
        self.assertEqual(first["kind"], "callback_received")
        self.assertTrue(first["created_at"].endswith(("Z", "+00:00")))
        self.assertNotIn(first["id"], [row["id"] for row in self.client.get(notification_path, headers=stranger).json()["items"]])
        self.assertEqual(self.client.put(f"{notification_path}/{first['id']}/read", headers=stranger).status_code, 404)
        pending, = self.client.get("/callbacks/provider", headers=owner).json()
        self.assertEqual(self.client.put(f"/callbacks/reject/{pending['id']}", headers=owner).status_code, 200)
        self.assertEqual(self.client.get(notification_path, headers=sender).json()["items"][0]["kind"], "callback_declined")
        self.assertEqual(self.client.post("/callbacks/create", headers=sender, params=params).status_code, 200)
        result = self.client.put(f"{notification_path}/read-all", headers=owner, params={"through_id": first["id"]})
        self.assertEqual(result.status_code, 204, result.text)
        latest, previous = self.client.get(notification_path, headers=owner).json()["items"]
        self.assertFalse(latest["is_read"])
        self.assertTrue(previous["is_read"])
        self.assertEqual(self.client.put(f"{notification_path}/{latest['id']}/read", headers=owner).status_code, 204)
        self.assertEqual(self.client.get(notification_path, headers=owner).json()["unread_count"], 0)
        self.assertEqual(self.client.get(notification_path, headers=sender).json()["unread_count"], 1)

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
        self.assertEqual(self.client.get("/callbacks/provider", headers=customer).json(), [])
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

    def test_sample_identity_cannot_be_approved(self):
        owner = self.account("SampleIdentity", "customer", "")
        admin = self.admin()
        sample = self.client.post("/verification/submit", headers={**self.auth(owner), "Content-Type": "application/pdf"},
                                  params={"document_type": "sample"}, content=b"%PDF-1.4\n%%EOF")
        self.assertEqual(sample.status_code, 202)
        decision = self.client.put(f"/admin/verifications/{owner['user_id']}", headers=admin,
                                   json={"status": "approved", "revision": sample.json()["revision"]})
        self.assertEqual(decision.status_code, 422)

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
