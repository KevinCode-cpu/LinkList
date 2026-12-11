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
            service = Service(provider_id=cls.provider["user_id"], title="Fix pipes", average_rating=5.0, total_reviews=2)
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
