import os
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from fastapi.testclient import TestClient


class MarketplaceTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.directory = tempfile.TemporaryDirectory()
        cls.env = patch.dict(os.environ, {
            "DATABASE_URL": "sqlite:///" + (Path(cls.directory.name) / "test.db").as_posix(),
            "COOKIE_SECURE": "false",
            "PUBLIC_ORIGIN": "http://testserver",
        })
        cls.env.start()
        from app.core.database import engine
        from app.main import app

        cls.engine = engine
        cls.app = app

    @classmethod
    def tearDownClass(cls):
        cls.engine.dispose()
        cls.env.stop()
        cls.directory.cleanup()

    def checked(self, response, expected):
        self.assertEqual(response.status_code, expected, response.text)
        return response.json() if expected != 204 else None

    def register(self, client, name, role, number):
        email = name.lower().replace(" ", ".") + "@example.test"
        password = "linklist-test-password"
        self.checked(client.post("/api/auth/register", json={
            "full_name": name, "email": email, "phone": number, "role": role, "password": password,
        }), 201)
        return self.checked(client.post("/api/auth/login", json={"email": email, "password": password}), 200)

    def publish(self, provider):
        self.checked(provider.put("/api/provider-profile/me", json={
            "business_name": "Test Local Plumbing", "about": "Test profile", "experience_years": 8,
        }), 200)
        return self.checked(provider.post("/api/services/create", json={
            "title": "Kitchen plumbing", "description": "Repair sinks and kitchen plumbing",
            "category": "home-daily-life", "hourly_rate": 600, "district": "Ranchi", "state": "Jharkhand",
        }), 201)

    def test_logout_revokes_session_and_origin_is_enforced(self):
        with TestClient(self.app) as client:
            account = self.register(client, "Session Customer", "customer", "+910000000001")
            self.assertEqual(self.checked(client.get("/api/auth/session"), 200), account)
            cookie = client.cookies["linklist_session"]
            cross_origin = client.post("/api/auth/logout", headers={"Origin": "https://elsewhere.test"})
            self.checked(cross_origin, 403)
            self.assertEqual(self.checked(client.get("/api/auth/session"), 200), account)
            self.checked(client.post("/api/auth/logout"), 204)
            self.checked(client.get("/api/auth/session"), 401)
            client.cookies.set("linklist_session", cookie, domain="testserver.local", path="/")
            self.checked(client.get("/api/auth/session"), 401)

    def test_discovery_callback_privacy_bookmark_and_review(self):
        with TestClient(self.app) as provider, TestClient(self.app) as customer:
            provider_id = self.register(provider, "Plumbing Provider", "provider", "+910000000002")["id"]
            self.register(customer, "Plumbing Customer", "customer", "+910000000003")
            service_id = self.publish(provider)["id"]

            category = "/api/providers/category/home-daily-life"
            services = self.checked(customer.get(category, params={"q": "plumb", "district": "Ranchi"}), 200)
            self.assertIn(service_id, [service["service_id"] for service in services])
            public = TestClient(self.app).get(f"/api/public/service/{service_id}")
            self.checked(public, 200)
            self.assertNotIn("password_hash", public.text)
            self.assertNotIn("+910000000002", public.text)

            self.checked(customer.post("/api/saved-providers/save", params={"provider_id": provider_id}), 200)
            saved = self.checked(customer.get("/api/saved-providers/"), 200)
            self.assertEqual(saved[0]["provider_id"], provider_id)
            self.assertNotIn("whatsapp", saved[0])
            self.checked(customer.delete(f"/api/saved-providers/{provider_id}"), 204)

            route = "/api/callbacks/create"
            params = {"provider_id": provider_id, "requested_time": "Now"}
            request_id = self.checked(customer.post(route, params=params), 201)["id"]
            self.assertEqual(self.checked(customer.post(route, params=params), 201)["id"], request_id)
            pending = self.checked(customer.get("/api/callbacks/my-requests"), 200)[0]
            self.assertEqual(pending["status"], "pending")
            self.assertIsNone(pending["phone"])
            self.checked(customer.post(f"/api/reviews/{service_id}", json={"rating": 5, "comment": "Great service"}), 403)

            self.assertEqual(self.checked(provider.get("/api/callbacks/provider"), 200)[0]["id"], request_id)
            self.checked(provider.put(f"/api/callbacks/accept/{request_id}"), 200)
            accepted = self.checked(customer.get("/api/callbacks/my-requests"), 200)[0]
            self.assertEqual(accepted["phone"], "+910000000002")
            self.checked(customer.post(f"/api/reviews/{service_id}", json={"rating": 5, "comment": "Great service"}), 201)
            listings = self.checked(customer.get(category, params={"q": "plumb"}), 200)
            reviewed = next(service for service in listings if service["service_id"] == service_id)
            self.assertEqual((reviewed["rating"], reviewed["total_reviews"]), (5, 1))
            self.checked(customer.post(f"/api/reviews/{service_id}", json={"rating": 4, "comment": "Repeat review"}), 409)

            next_id = self.checked(customer.post(route, params=params), 201)["id"]
            self.checked(provider.put(f"/api/callbacks/reject/{next_id}"), 200)
            rejected = self.checked(customer.get("/api/callbacks/my-requests"), 200)[0]
            self.assertEqual(rejected["status"], "rejected")
            self.assertIsNone(rejected["phone"])

    def test_job_post_application_and_assignment(self):
        with TestClient(self.app) as provider, TestClient(self.app) as customer:
            self.register(provider, "Job Provider", "provider", "+910000000004")
            self.register(customer, "Job Customer", "customer", "+910000000005")
            self.checked(provider.put("/api/provider-profile/me", json={
                "business_name": "Job Provider", "experience_years": 3,
            }), 200)
            job_id = self.checked(customer.post("/api/jobs/post", json={
                "title": "Repair the kitchen sink", "description": "The kitchen sink faucet needs replacing",
                "category": "home-daily-life", "budget": 2500, "district": "Ranchi", "state": "Jharkhand",
            }), 201)["id"]
            self.assertIn(job_id, [job["id"] for job in self.checked(provider.get("/api/jobs/"), 200)])
            application_id = self.checked(provider.post("/api/applications/apply", params={"job_id": job_id}, json={
                "proposed_price": 1900, "message": "Can take this job tomorrow",
            }), 201)["id"]
            self.assertEqual(self.checked(customer.get(f"/api/applications/job/{job_id}"), 200)[0]["id"], application_id)
            self.checked(customer.post("/api/applications/accept", params={"application_id": application_id}), 200)
            self.assertEqual(self.checked(customer.get("/api/jobs/mine"), 200)[0]["status"], "assigned")
            self.assertEqual(self.checked(provider.get("/api/applications/mine"), 200)[0]["status"], "accepted")
