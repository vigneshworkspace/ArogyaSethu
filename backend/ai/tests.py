from django.contrib.auth import get_user_model
from django.test import SimpleTestCase
from rest_framework import status
from rest_framework.test import APITestCase

from .services import AIService

User = get_user_model()


class AIServiceTests(APITestCase):
    """No GEMINI_API_KEY in tests -> canned fallback path exercised."""

    def test_chat_appends_disclaimer_en(self):
        reply = AIService.chat("I have a headache", "en")
        self.assertIn("not a diagnosis", reply.lower())

    def test_symptoms_localized_fallback_hi(self):
        reply = AIService.analyze_symptoms("बुखार", "hi")
        # Hindi disclaimer marker present.
        self.assertIn("निदान", reply)

    def test_unknown_language_defaults_to_en(self):
        reply = AIService.chat("hello", "fr")
        self.assertIn("not a diagnosis", reply.lower())


class GroqToolLoopTests(APITestCase):
    """Groq tool-calling loop with the HTTP layer mocked out."""

    def test_tool_call_round_trip(self):
        from unittest import mock

        from clinical.models import Doctor
        from core.models import VerificationStatus

        Doctor.objects.create(
            name="Dr. G",
            speciality="Cardiologist",
            hospital_name="H",
            city="Pune",
            verification_status=VerificationStatus.APPROVED,
        )

        replies = iter(
            [
                {  # round 1: model asks for the search_doctors tool
                    "role": "assistant",
                    "content": None,
                    "tool_calls": [
                        {
                            "id": "call_1",
                            "type": "function",
                            "function": {"name": "search_doctors", "arguments": '{"city": "Pune"}'},
                        }
                    ]
                },
                {"content": "Found Dr. G in Pune."},  # round 2: final answer
            ]
        )
        captured: list[list[dict]] = []

        def fake_groq_chat(messages, tools=None):
            captured.append(list(messages))
            return next(replies)

        actions: list[dict] = []
        with mock.patch.object(AIService, "_groq_chat", side_effect=fake_groq_chat):
            reply = AIService._groq_tool_loop("find a doctor in pune", "en", [], [], actions)

        self.assertEqual(reply, "Found Dr. G in Pune.")
        self.assertEqual(actions[0]["type"], "doctors")
        self.assertEqual(actions[0]["doctors"][0]["name"], "Dr. G")
        # Second request carries the assistant tool_calls + the tool result.
        roles = [m["role"] for m in captured[1]]
        self.assertIn("tool", roles)
        self.assertEqual(captured[1][-1]["tool_call_id"], "call_1")


class AIEndpointTests(APITestCase):
    def setUp(self):
        user = User.objects.create_user(email="u@example.com", password="pw123456", name="U", role="patient")
        # Clerk owns identity now; authenticate directly as the user under test.
        self.client.force_authenticate(user=user)

    def test_chat_endpoint(self):
        resp = self.client.post("/api/ai/chat/", {"prompt": "I feel tired", "language": "en"}, format="json")
        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        self.assertIn("reply", resp.json())

    def test_symptoms_endpoint_requires_auth(self):
        self.client.force_authenticate(user=None)  # drop auth
        resp = self.client.post("/api/ai/symptoms/", {"symptoms": "fever"}, format="json")
        self.assertEqual(resp.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_chat_stream_endpoint_sse(self):
        resp = self.client.post(
            "/api/ai/chat/stream/", {"message": "I have a mild fever", "language": "hi"}, format="json"
        )
        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        self.assertEqual(resp["Content-Type"], "text/event-stream")
        body = b"".join(resp.streaming_content).decode()
        self.assertIn("data:", body)
        self.assertIn("[DONE]", body)

    def test_chat_stream_doctor_intent_emits_actions(self):
        # Keyless fallback path: "doctor" intent triggers the search_doctors tool.
        from clinical.models import Doctor
        from core.models import VerificationStatus

        Doctor.objects.create(
            name="Dr. A",
            speciality="Cardiologist",
            hospital_name="H",
            city="Pune",
            verification_status=VerificationStatus.APPROVED,
        )
        resp = self.client.post(
            "/api/ai/chat/stream/", {"message": "find me a doctor", "language": "en"}, format="json"
        )
        body = b"".join(resp.streaming_content).decode()
        self.assertIn('"actions"', body)
        self.assertIn("Dr. A", body)

    def test_chat_stream_requires_message(self):
        resp = self.client.post("/api/ai/chat/stream/", {}, format="json")
        self.assertEqual(resp.status_code, status.HTTP_400_BAD_REQUEST)

    def test_predict_endpoint_mock(self):
        resp = self.client.post("/api/ai/predict/diabetes/", {"age": 40, "bmi": 22.5}, format="json")
        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        data = resp.json()
        # camelCase on the wire (djangorestframework-camel-case).
        self.assertIn("riskLevel", data)
        self.assertIn("prediction", data)
        self.assertIn("confidence", data)


class RiskModelContractTests(SimpleTestCase):
    """Guards the two things that break the Risk Screener silently.

    1. Loader encodings. Each raw dataset is remapped into the encoding
       `components/patient/RiskScreener.tsx` actually sends (UCI heart codes
       cp/slope/thal differently, ILPD stores gender as a string, the CKD ARFF
       stores yes/no). If a loader drifts, training still succeeds and the
       metrics still look fine — but the deployed model then receives values it
       never saw, and nothing else in the stack notices.
    2. The predict() response contract the UI renders.
    """

    BINARY = (0, 1)
    EXPECTED_BOUNDS = {
        "heart": {
            "sex": BINARY, "cp": (0, 3), "fbs": BINARY, "restecg": (0, 2),
            "exang": BINARY, "slope": (0, 2), "ca": (0, 4), "thal": (1, 3),
        },
        "liver": {"gender": BINARY},
        "kidney": {
            "rbc": BINARY, "pc": BINARY, "pcc": BINARY, "ba": BINARY, "htn": BINARY,
            "dm": BINARY, "cad": BINARY, "appet": BINARY, "pe": BINARY, "ane": BINARY,
            "al": (0, 5), "su": (0, 5),
        },
        "diabetes": {
            "gender": BINARY, "hypertension": BINARY, "heart_disease": BINARY,
            "smoking_history": BINARY, "high_chol": BINARY, "physical_activity": BINARY,
            "general_health": (1, 5), "age": (18, 90),
        },
        "lungs": {
            "gender": BINARY, "smoking": BINARY, "yellow_fingers": BINARY,
            "anxiety": BINARY, "peer_pressure": BINARY, "chronic_disease": BINARY,
            "fatigue": BINARY, "allergy": BINARY, "wheezing": BINARY, "alcohol": BINARY,
            "coughing": BINARY, "shortness_of_breath": BINARY,
            "swallowing_difficulty": BINARY, "chest_pain": BINARY,
        },
    }

    def test_loaders_match_the_frontend_encoding(self):
        import numpy as np

        from .ml import train as T

        if not (T.DATA / "lung_cancer_survey.csv").exists():
            self.skipTest("raw datasets not present (see ai/ml/data/DATASETS.md)")

        for task in T.TASKS:
            with self.subTest(disease=task.key):
                X, y = task.loader()
                self.assertEqual(X.shape[1], len(task.features))
                self.assertGreater(len(y), 0)
                self.assertTrue(set(np.unique(y)).issubset({0, 1}))
                self.assertGreater(y.sum(), 0, "no positive cases parsed")
                self.assertLess(y.sum(), len(y), "no negative cases parsed")

                for name, (lo, hi) in self.EXPECTED_BOUNDS[task.key].items():
                    col = X[:, task.features.index(name)]
                    seen = col[~np.isnan(col)]
                    self.assertTrue(
                        seen.size and seen.min() >= lo and seen.max() <= hi,
                        f"{task.key}.{name} spans [{seen.min()}, {seen.max()}], "
                        f"but the UI only ever sends [{lo}, {hi}]",
                    )

    def test_predict_returns_the_ui_contract(self):
        from .ml import predict as ml_predict

        trained = ml_predict.available()
        if not trained:
            self.skipTest("no trained models (run: python -m ai.ml.train)")

        for disease in trained:
            with self.subTest(disease=disease):
                bundle = ml_predict.load_bundle(disease)
                # Mid-range value for every expected feature: a plausible patient.
                features = {name: 1.0 for name in bundle["features"]}
                result = ml_predict.predict(disease, features)
                self.assertEqual(result["featuresExpected"], len(bundle["features"]))
                self.assertIn(result["risk_level"], {"Low", "Moderate", "High"})
                self.assertTrue(0.0 <= result["raw"] <= 1.0)
                # Both are the same probability, but rounded independently
                # (raw to 4dp, confidence to 1dp), so allow one rounding step.
                self.assertAlmostEqual(result["confidence"], result["raw"] * 100, delta=0.1)
                self.assertTrue(result["disclaimer"])

    def test_predict_ignores_unknown_disease(self):
        from .ml import predict as ml_predict

        self.assertIsNone(ml_predict.predict("not-a-disease", {"age": 40}))

    def test_predict_risk_falls_back_when_untrained(self):
        from . import ml_mocks

        result = ml_mocks.predict_risk("not-a-disease", {"age": 40.0})
        self.assertIn(result["risk_level"], {"Low", "Moderate", "High"})
        self.assertTrue(0.0 <= result["raw"] <= 1.0)
