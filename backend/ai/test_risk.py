"""Tests for POST /api/predict/<disease>/ (tabular disease-risk screener).

Runs identically on SQLite and Postgres: no DB-specific SQL and no rows are
written — the endpoint is a pure heuristic over the request body.
"""
from django.contrib.auth import get_user_model
from rest_framework.test import APITestCase

from core.test_support import ClerkAuthTestMixin

from .risk import MODEL_VERSION, SUPPORTED_DISEASES, predict_risk

User = get_user_model()


def _url(disease):
    return f"/api/predict/{disease}/"


# Representative feature payloads per disease (camelCase, as the frontend sends).
_FEATURES = {
    "diabetes": {"glucose": 190, "hba1c": 11.0, "bmi": 38, "age": 60},
    "heart": {"cholesterol": 320, "restingBp": 190, "age": 70, "oldpeak": 5.0},
    "liver": {"totalBilirubin": 9.0, "alt": 180, "ast": 260, "age": 65},
    "kidney": {"serumCreatinine": 9.5, "bloodUrea": 160, "hemoglobin": 8.5, "age": 75},
    "lungs": {"smoking": True, "age": 78, "shortnessOfBreath": True, "chestPain": True},
}

_RESPONSE_KEYS = {"disease", "risk", "level", "topFactors", "modelVersion", "stub"}


class RiskPredictHeuristicTests(ClerkAuthTestMixin, APITestCase):
    """Direct unit tests of the pure heuristic (no HTTP)."""

    def test_low_risk_for_healthy_inputs(self):
        result = predict_risk("diabetes", {"glucose": 80, "hba1c": 5.0, "bmi": 21, "age": 25})
        self.assertLess(result["risk"], 0.34)
        self.assertEqual(result["level"], "low")
        self.assertTrue(result["stub"])
        self.assertEqual(result["model_version"], MODEL_VERSION)

    def test_high_risk_for_severe_inputs(self):
        result = predict_risk("diabetes", _FEATURES["diabetes"])
        self.assertGreaterEqual(result["risk"], 0.67)
        self.assertEqual(result["level"], "high")
        # Strongest contributors surfaced, capped at 3.
        self.assertTrue(1 <= len(result["top_factors"]) <= 3)

    def test_unknown_feature_keys_ignored(self):
        result = predict_risk("heart", {"totallyMadeUp": 999, "age": 70})
        self.assertIn("risk", result)
        self.assertLessEqual(result["risk"], 1.0)

    def test_no_recognized_features_scores_zero(self):
        result = predict_risk("liver", {"unrelated": 5})
        self.assertEqual(result["risk"], 0.0)
        self.assertEqual(result["level"], "low")
        self.assertEqual(result["top_factors"], [])

    def test_key_matching_is_separator_insensitive(self):
        camel = predict_risk("diabetes", {"fastingGlucose": 190})
        snake = predict_risk("diabetes", {"fasting_glucose": 190})
        self.assertEqual(camel["risk"], snake["risk"])
        self.assertGreater(camel["risk"], 0.0)


class RiskPredictEndpointTests(ClerkAuthTestMixin, APITestCase):
    def setUp(self):
        super().setUp()
        self.patient = User.objects.create_user(
            email="pt@example.com", password="pw123456", name="Pat", role="patient"
        )
        self.doctor = User.objects.create_user(
            email="doc@example.com", password="pw123456", name="Doc", role="doctor"
        )

    # ---- happy path: every disease returns a valid shape --------------------
    def test_each_disease_returns_valid_shape(self):
        self.auth_as(self.patient)
        for disease in SUPPORTED_DISEASES:
            with self.subTest(disease=disease):
                res = self.client.post(_url(disease), {"features": _FEATURES[disease]}, format="json")
                self.assertEqual(res.status_code, 200, res.content)
                body = res.json()
                self.assertEqual(set(body.keys()), _RESPONSE_KEYS)
                self.assertEqual(body["disease"], disease)
                self.assertIsInstance(body["risk"], float)
                self.assertTrue(0.0 <= body["risk"] <= 1.0)
                self.assertIn(body["level"], ("low", "moderate", "high"))
                self.assertIsInstance(body["topFactors"], list)
                self.assertEqual(body["modelVersion"], MODEL_VERSION)
                self.assertIs(body["stub"], True)

    def test_any_authenticated_role_may_screen(self):
        # A doctor (not just patients) can call the screener.
        self.auth_as(self.doctor)
        res = self.client.post(_url("heart"), {"features": _FEATURES["heart"]}, format="json")
        self.assertEqual(res.status_code, 200, res.content)

    def test_response_is_camel_case(self):
        self.auth_as(self.patient)
        res = self.client.post(_url("diabetes"), {"features": _FEATURES["diabetes"]}, format="json")
        wire = res.json()
        self.assertIn("topFactors", wire)
        self.assertIn("modelVersion", wire)
        self.assertNotIn("top_factors", wire)
        self.assertNotIn("model_version", wire)

    # ---- unknown disease -> 400 --------------------------------------------
    def test_unknown_disease_400(self):
        self.auth_as(self.patient)
        res = self.client.post(_url("cancer"), {"features": {"age": 50}}, format="json")
        self.assertEqual(res.status_code, 400)

    # ---- bad body -> 400 ----------------------------------------------------
    def test_missing_features_400(self):
        self.auth_as(self.patient)
        res = self.client.post(_url("diabetes"), {}, format="json")
        self.assertEqual(res.status_code, 400)

    def test_features_not_a_dict_400(self):
        self.auth_as(self.patient)
        res = self.client.post(_url("diabetes"), {"features": "oops"}, format="json")
        self.assertEqual(res.status_code, 400)

    def test_empty_features_400(self):
        self.auth_as(self.patient)
        res = self.client.post(_url("diabetes"), {"features": {}}, format="json")
        self.assertEqual(res.status_code, 400)

    # ---- auth required -> 401 ----------------------------------------------
    def test_unauthenticated_401(self):
        res = self.client.post(_url("diabetes"), {"features": {"age": 50}}, format="json")
        self.assertEqual(res.status_code, 401)
