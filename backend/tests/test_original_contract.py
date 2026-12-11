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
        applied = self.client.post("/applications/apply", headers=provider, params={
            "job_id": job_id, "provider_id": self.provider["user_id"],
        }, json={"proposed_price": 800, "message": "Available today"})
        self.assertEqual(applied.status_code, 200, applied.text)
        from app.core.database import SessionLocal
        from app.models.job import Job
        from app.models.job_application import JobApplication
        with SessionLocal() as db:
            application_id = db.query(JobApplication.id).filter_by(job_id=job_id).scalar()
        accepted = self.client.post("/applications/accept", headers=customer, params={"application_id": application_id})
        self.assertEqual(accepted.status_code, 200, accepted.text)
        with SessionLocal() as db:
            self.assertEqual(db.get(Job, job_id).status, "assigned")
            self.assertEqual(db.get(JobApplication, application_id).status, "accepted")

    def test_callback_discloses_only_the_accepted_contact(self):
        path = "/public/service/" + str(self.service_id)
        public = self.client.get(path).json()
        self.assertEqual(public["title"], "Fix pipes")
        self.assertNotIn("password_hash", public["provider"])
        self.assertIsNone(public["profile"]["whatsapp"])
        customer = self.auth(self.customer)
        provider = self.auth(self.provider)
        self.assertEqual(self.client.post("/callbacks/create", headers=customer, params={
            "provider_id": self.provider["user_id"], "requested_time": "Now",
        }).status_code, 200)
        pending = self.client.get("/callbacks/my-requests", headers=customer).json()[0]
        self.assertIsNone(pending["phone"])
        self.assertIsNone(self.client.get(path, headers=customer).json()["profile"]["whatsapp"])
        self.assertEqual(self.client.put("/callbacks/accept/" + str(pending["id"]), headers=provider).status_code, 200)
        accepted = self.client.get("/callbacks/my-requests", headers=customer).json()[0]
        self.assertEqual(accepted["phone"], "+12025550101")
        self.assertEqual(self.client.get(path, headers=customer).json()["profile"]["whatsapp"], "+12025550101")
        self.assertIsNone(self.client.get(path).json()["profile"]["whatsapp"])
