"""WF-E2 milestone data stays illustrative and never promises money."""

import json
from pathlib import Path

DATA = Path(__file__).resolve().parents[1] / "app" / "data" / "incentives.json"


def test_every_milestone_has_a_null_amount_and_empty_source() -> None:
    payload = json.loads(DATA.read_text(encoding="utf-8"))
    assert payload["reviewed_by_clinician"] is False
    assert payload["milestones"]
    for milestone in payload["milestones"]:
        assert milestone["amount_inr"] is None
        assert milestone["source"] == ""
        assert milestone["target"] is None or milestone["target"] >= 1
        assert "\u20b9" not in json.dumps(milestone)


def test_milestones_cover_the_workflow_categories() -> None:
    payload = json.loads(DATA.read_text(encoding="utf-8"))
    assert {item["id"] for item in payload["milestones"]} == {
        "anc_visits",
        "institutional_delivery",
        "hbnc_visits",
        "immunisation_entries",
    }
    hbnc = next(item for item in payload["milestones"] if item["id"] == "hbnc_visits")
    assert hbnc["target"] == 6
    assert hbnc["target_csection"] == 7
