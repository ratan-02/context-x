"""Exercise the external tester's evaluator without inference or team answer keys."""
import unittest
from external.evaluate import parse, score, validate


class ExternalEvaluator(unittest.TestCase):
    def setUp(self):
        docs = [{"id": str(i), "text": "Synthetic record"} for i in range(30)]
        self.fixture = {"input": {"case_id": 7, "question": "?", "documents": docs},
                        "decision": "eligible", "sets": [["1","2","3"], ["4","5","6"]]}

    def test_best_set_and_partial_credit(self):
        validate([self.fixture])
        for ids, expected in [("321", 100), ("456", 100), ("12", 88), ("12345", 85)]:
            out = dict(decision="eligible", evidence=list(ids))
            self.assertEqual(score(out, self.fixture)["score"], expected)

    def test_evidence_independent_of_decision(self):
        out = dict(decision="ineligible", evidence=list("123"))
        self.assertEqual(score(out, self.fixture)["score"], 60)

    def test_invalid_response(self):
        for ids in ([], ["1","1"], list("123456"), ["missing"], [1], "1"):
            self.assertFalse(score(dict(decision="eligible", evidence=ids), self.fixture)["valid"])
        for out in (None, {}, dict(decision="unknown", evidence=["1"]),
                    dict(decision="eligible", evidence=["1"], reason="extra")):
            self.assertEqual(score(out, self.fixture)["score"], 0)
        with self.assertRaises(ValueError):
            parse('{"evidence":[],"evidence":[]}')

    def test_reference_validation(self):
        with self.assertRaises(ValueError):
            validate([self.fixture, self.fixture])
        with self.assertRaises(ValueError):
            validate([dict(self.fixture, sets=[["invalid"]])])
        self.fixture["input"]["documents"].pop()
        with self.assertRaises(ValueError):
            validate([self.fixture])


if __name__ == "__main__":
    unittest.main()
