"""Field extraction, table driven.

The three demo utterances are the acceptance baseline (A1.2); everything else
here pins the phrasing variants a real transcript throws at the extractor.
"""

from __future__ import annotations

from datetime import date

import pytest

from app.nlp.extractor import extract

TODAY = date(2026, 11, 28)


def values(text: str) -> dict[str, object]:
    extraction = extract(text, TODAY)
    return {name: candidate.value for name, candidate in extraction.candidates.items()}


def match_type(text: str, field_name: str) -> str:
    extraction = extract(text, TODAY)
    return extraction.candidates[field_name].match_type


class TestMedicinesAreNotPeople:
    """A medicine noun before "ki" must never be read as the patient's name."""

    def test_a_medicine_does_not_become_the_name(self) -> None:
        for text in (
            "roz iron ki goli leti hoon",
            "calcium ki dawa leti hoon",
            "iron aur calcium ki dawa leti hoon",
        ):
            assert "name" not in values(text), text

    def test_goli_and_dawa_are_recorded_as_medicines(self) -> None:
        assert values("roz iron ki goli leti hoon")["medications"] == ["iron_folic"]
        assert values("calcium ki dawa leti hoon")["medications"] == ["calcium"]
        assert sorted(values("iron tablet aur calcium leti hoon")["medications"]) == [
            "calcium",
            "iron_folic",
        ]

    def test_a_date_is_not_read_as_blood_pressure(self) -> None:
        # The date itself is filled by the model tier; the rules must not turn it
        # into a BP of 20 over 12 on the way there.
        assert "bp" not in values("agli visit 20/12/2026")
        assert "bp" not in values("agli visit 2026-12-20")


class TestReadingsAreNotDiagnoses:
    """A measured value must not be reported as the condition it measures."""

    @pytest.mark.parametrize(
        "text",
        [
            "My BP is 110/70",
            "Sunita ka BP 128/82 hai",
            "mera sugar 250 hai",
            "mujhe BP hai 150/100",
        ],
    )
    def test_a_reading_is_not_a_condition(self, text: str) -> None:
        assert "conditions" not in values(text), text

    def test_a_copula_between_the_word_and_the_value_still_suppresses_it(self) -> None:
        assert values("sugar was 98") == {"blood_sugar": 98}


class TestNextVisitPhrasings:
    def test_english_in_and_after_forms(self) -> None:
        assert values("next visit in one month")["next_visit"] == "2026-12-28"
        assert values("next visit after two weeks")["next_visit"] == "2026-12-12"
        assert values("next visit in 30 days")["next_visit"] == "2026-12-28"

    def test_hinglish_forms_still_work(self) -> None:
        assert values("agli visit 4 din baad")["next_visit"] == "2026-12-02"


class TestSampleUtterances:
    """A1.2: samples a, b and c extract exactly the expected fields."""

    def test_sample_a_fields(self) -> None:
        assert values(
            "Sunita, saat mahine, BP ek sau pachaas by ek sau, sar dard hai, gaon Rampur."
        ) == {
            "name": "Sunita",
            "village": "Rampur",
            "pregnancy_months": 7,
            "bp": {"sys": 150, "dia": 100},
            "symptoms": ["headache"],
        }

    def test_sample_b_fields(self) -> None:
        assert values(
            "Meena ka bachcha, das din ka, doodh nahi pee raha, bukhar hai."
        ) == {
            "name": "Meena",
            "baby_age_days": 10,
            "hbnc_day": 10,
            "symptoms": ["not_feeding", "fever"],
        }

    def test_sample_c_fields(self) -> None:
        assert values(
            "Kavita, chhe mahine, BP ek sau bees by assi, weight pachpan kilo."
        ) == {
            "name": "Kavita",
            "pregnancy_months": 6,
            "bp": {"sys": 120, "dia": 80},
            "weight_kg": 55.0,
        }

    @pytest.mark.parametrize(
        ("text", "expected"),
        [
            (
                "Sunita, saat mahine, BP ek sau pachaas by ek sau, sar dard hai, gaon Rampur.",
                "antenatal",
            ),
            ("Meena ka bachcha, das din ka, doodh nahi pee raha, bukhar hai.", "newborn"),
            ("Kavita, chhe mahine, BP ek sau bees by assi, weight pachpan kilo.", "antenatal"),
        ],
    )
    def test_visit_kind(self, text: str, expected: str) -> None:
        assert extract(text, TODAY).visit_kind == expected

    @pytest.mark.parametrize(
        "text",
        [
            "Sunita, saat mahine, BP ek sau pachaas by ek sau, sar dard hai, gaon Rampur.",
            "Meena ka bachcha, das din ka, doodh nahi pee raha, bukhar hai.",
            "Kavita, chhe mahine, BP ek sau bees by assi, weight pachpan kilo.",
        ],
    )
    def test_samples_do_not_invent_a_visit_type(self, text: str) -> None:
        """visit_type is only set when the note names it explicitly."""
        assert "visit_type" not in values(text)


class TestBloodPressure:
    @pytest.mark.parametrize(
        ("text", "expected"),
        [
            ("bp 150/100", {"sys": 150, "dia": 100}),
            ("bp 150 by 100", {"sys": 150, "dia": 100}),
            ("bp 150 over 100", {"sys": 150, "dia": 100}),
            ("blood pressure 120/80", {"sys": 120, "dia": 80}),
            ("bp ek sau bees by assi", {"sys": 120, "dia": 80}),
            ("बीपी एक सौ पचास बाय एक सौ", {"sys": 150, "dia": 100}),
        ],
    )
    def test_strict_forms(self, text: str, expected: dict[str, int]) -> None:
        assert values(text)["bp"] == expected
        assert match_type(text, "bp") == "strict"

    def test_bare_fraction_is_loose(self) -> None:
        assert values("150/100")["bp"] == {"sys": 150, "dia": 100}
        assert match_type("150/100", "bp") == "loose"

    def test_implausible_value_is_still_extracted(self) -> None:
        """Validation belongs to the rules layer; the extractor reports what was said."""
        assert values("bp 50/30")["bp"] == {"sys": 50, "dia": 30}


class TestMeasurements:
    @pytest.mark.parametrize(
        ("text", "field_name", "expected"),
        [
            ("7 mahine", "pregnancy_months", 7),
            ("chhe mahine", "pregnancy_months", 6),
            ("6 months pregnant", "pregnancy_months", 6),
            ("32 hafte", "pregnancy_weeks", 32),
            ("32 weeks", "pregnancy_weeks", 32),
            ("das din ka", "baby_age_days", 10),
            ("20 days old", "baby_age_days", 20),
        ],
    )
    def test_pregnancy_and_baby_age(
        self, text: str, field_name: str, expected: int
    ) -> None:
        assert values(text)[field_name] == expected

    @pytest.mark.parametrize(
        ("text", "expected", "kind"),
        [
            ("weight 55 kilo", 55.0, "strict"),
            ("vajan pachpan kilo", 55.0, "strict"),
            ("55 kilo", 55.0, "loose"),
            ("weight dedh kilo", 1.5, "strict"),
        ],
    )
    def test_weight(self, text: str, expected: float, kind: str) -> None:
        assert values(text)["weight_kg"] == expected
        assert match_type(text, "weight_kg") == kind


class TestNextVisit:
    @pytest.mark.parametrize(
        ("text", "expected"),
        [
            ("agli visit kal", "2026-11-29"),
            ("parson aana", "2026-11-30"),
            ("3 din baad", "2026-12-01"),
            ("agle hafte", "2026-12-05"),
            ("do hafte baad", "2026-12-12"),
            ("agle mahine", "2026-12-28"),
        ],
    )
    def test_relative_dates(self, text: str, expected: str) -> None:
        assert values(text)["next_visit"] == expected


class TestSymptoms:
    def test_multiple_symptoms_keep_text_order(self) -> None:
        assert values("bukhar hai aur sar dard bhi")["symptoms"] == ["fever", "headache"]

    def test_single_symptom(self) -> None:
        assert values("khoon aa raha hai")["symptoms"] == ["bleeding"]

    def test_no_symptom_means_no_field(self) -> None:
        assert "symptoms" not in values("sab theek hai")


class TestNamesAndVillages:
    @pytest.mark.parametrize(
        ("text", "expected"),
        [
            ("Sunita, saat mahine", "Sunita"),
            ("sunita saat mahine", "Sunita"),
            ("Meena ka bachcha", "Meena"),
            ("Namaste, Sunita bol rahi hoon", "Sunita"),
        ],
    )
    def test_name_found(self, text: str, expected: str) -> None:
        assert values(text)["name"] == expected

    def test_unknown_name_is_not_guessed(self) -> None:
        assert "name" not in values("Namaste, kya haal hai")

    @pytest.mark.parametrize(
        ("text", "expected"),
        [
            ("gaon Rampur", "Rampur"),
            ("village Shivpur", "Shivpur"),
        ],
    )
    def test_village_found(self, text: str, expected: str) -> None:
        assert values(text)["village"] == expected

    def test_devanagari_village_resolves_to_the_demo_name(self) -> None:
        """NLP-1: the Devanagari place and "Rampur" share a phonetic key.

        The score is 0.95 rather than 1.0 and the match is loose, so the field can
        still be read back; it is not treated as an exact spelling.
        """
        extraction = extract("गाँव रामपुर", TODAY)
        candidate = extraction.candidates["village"]
        assert candidate.value == "Rampur"
        assert candidate.match_type == "loose"
        assert candidate.match_score == 0.95

    def test_village_outside_the_demo_list_is_kept_but_unscored(self) -> None:
        """Dropping it would lose a real place name; keeping it forces a read-back."""
        extraction = extract("gaon Zzzqpur", TODAY)
        candidate = extraction.candidates["village"]
        assert candidate.match_score == 0.0
        assert candidate.match_type == "loose"


class TestVisitType:
    def test_explicit_anc(self) -> None:
        assert values("anc visit, 7 mahine")["visit_type"] == "anc"

    def test_explicit_immunisation(self) -> None:
        assert values("immunisation camp")["visit_type"] == "immunisation"


class TestRobustness:
    @pytest.mark.parametrize(
        "text",
        ["", "   ", "sab theek hai", "namaste", "aaj ghar gaya"],
    )
    def test_no_crash_and_no_invented_numbers(self, text: str) -> None:
        assert values(text) == {}

    def test_filler_words_do_not_create_fields(self) -> None:
        assert values("umm haan toh matlab theek hai") == {}

    def test_mixed_script_utterance(self) -> None:
        result = values("सुनीता, 7 महीने, बीपी 150/100, सर दर्द")
        assert result["pregnancy_months"] == 7
        assert result["bp"] == {"sys": 150, "dia": 100}
        assert result["symptoms"] == ["headache"]

    def test_realistic_full_note(self) -> None:
        result = values(
            "namaste, Sunita, saat mahine, bp ek sau pachaas by ek sau, "
            "weight pachpan kilo, sar dard hai, gaon Rampur, agli visit kal"
        )
        assert result["name"] == "Sunita"
        assert result["pregnancy_months"] == 7
        assert result["bp"] == {"sys": 150, "dia": 100}
        assert result["weight_kg"] == 55.0
        assert result["symptoms"] == ["headache"]
        assert result["village"] == "Rampur"
        assert result["next_visit"] == "2026-11-29"


def assert_fields(text: str, expected: dict[str, object]) -> None:
    """Every expected field is present with exactly that value."""
    got = values(text)
    for name, value in expected.items():
        assert name in got, f"{name} missing from {got} for {text!r}"
        assert got[name] == value, f"{name}={got[name]!r} for {text!r}"


class TestRealStyleTranscripts:
    """The failure the owner hit with a real microphone and a quiet room.

    These are the rows from the bug report. They are transcribed the way Chrome
    returns Hindi and Hinglish, not the way a test fixture usually looks.
    """

    def test_owner_sentence(self) -> None:
        extraction = extract(
            "ram ka BP 120 by 80 aur ram kodariya me rehta hai", TODAY
        )
        assert extraction.candidates["name"].value == "Ram"
        assert extraction.candidates["village"].value == "Kodariya"
        assert extraction.candidates["bp"].value == {"sys": 120, "dia": 80}

    def test_owner_sentence_reads_back_unknown_name_and_village(self) -> None:
        extraction = extract(
            "ram ka BP 120 by 80 aur ram kodariya me rehta hai", TODAY
        )
        assert extraction.candidates["name"].match_type == "loose"
        assert extraction.candidates["name"].match_score == 0.0
        assert extraction.candidates["village"].match_type == "loose"
        assert extraction.candidates["village"].match_score == 0.0

    def test_village_only_sentence_does_not_invent_a_name(self) -> None:
        extraction = extract("kodariya me rehta hai", TODAY)
        assert "name" not in extraction.candidates
        assert extraction.candidates["village"].value == "Kodariya"

    def test_name_before_residence_phrase(self) -> None:
        # The owner's sentence: the patient is named before the place, and the
        # phrase is the only thing that says so. Dropping Ram was a real defect.
        extraction = extract("ram kodariya me rehta hai", TODAY)
        assert extraction.candidates["name"].value == "Ram"
        assert extraction.candidates["name"].match_type == "loose"
        assert extraction.candidates["village"].value == "Kodariya"

    def test_devanagari_name_before_residence_phrase(self) -> None:
        extraction = extract("राम कोदरिया में रहता है", TODAY)
        assert extraction.candidates["name"].value == "राम"
        assert extraction.candidates["village"].value == "कोदरिया"

    def test_two_word_village_is_not_read_as_a_name(self) -> None:
        extraction = extract("rampur khurd me rehta hai", TODAY)
        assert "name" not in extraction.candidates

    def test_bp_spoken_diastolic_first_is_swapped(self) -> None:
        extraction = extract("uski bp 80/140 hai", TODAY)
        bp = extraction.candidates["bp"]
        assert bp.value == {"sys": 140, "dia": 80}
        assert bp.match_type == "loose"
        assert "bp_order_flipped" in bp.notes

    def test_full_owner_sentence(self) -> None:
        extraction = extract(
            "ram kodariya me rehta hai use bp hai uski bp 80/140 hai", TODAY
        )
        assert extraction.candidates["name"].value == "Ram"
        assert extraction.candidates["village"].value == "Kodariya"
        assert extraction.candidates["bp"].value == {"sys": 140, "dia": 80}

    def test_devanagari_sentence(self) -> None:
        assert_fields(
            "राम का बी पी 120 बाई 80 और राम कोदरिया में रहता है",
            {
                "name": "राम",
                "village": "कोदरिया",
                "bp": {"sys": 120, "dia": 80},
            },
        )

    def test_devanagari_blood_pressure_phrase(self) -> None:
        assert_fields(
            "राम का ब्लड प्रेशर 120 बाई 80 है",
            {"bp": {"sys": 120, "dia": 80}},
        )

    @pytest.mark.parametrize(
        "text",
        [
            "ram ka bp 120 80",
            "ram ka bp 120-80",
            "ram ka bp 120 x 80",
            "ram ka bp 120 bay 80",
            "ram ka bp 120 bai 80",
            "ram ka bp 120 baai 80",
            "ram ka bp 120 over 80",
            "ram ka bp 120 upar 80",
            "ram ka bp 120 ke upar 80",
            "ram ka bp 120 slash 80",
            "ram ka b p 120 by 80",
            "ram ka bee pee 120 by 80",
            "ram ka blood pressure 120 by 80",
            "ram ka pressure 120 by 80",
            "ram ka bp 120 bay 80 hai",
            "ram ka bp ek sau bees by assi",
            "ram ka bp १२० ८०",
            "राम का बीपी १२० बाई ८०",
            "ram ka bp 120/80 hai",
        ],
    )
    def test_blood_pressure_forms(self, text: str) -> None:
        assert values(text)["bp"] == {"sys": 120, "dia": 80}

    @pytest.mark.parametrize(
        ("text", "expected"),
        [
            ("sunita kodariya me rehta hai", "Kodariya"),
            ("sunita kodariya me rehti hai", "Kodariya"),
            ("sunita kodariya mein rehti hai", "Kodariya"),
            ("sunita kodariya me rahta hai", "Kodariya"),
            ("sunita kodariya me rahti hai", "Kodariya"),
            ("सुनीता कोदरिया में रहती है", "कोदरिया"),
            ("sunita badnagar gaon se hai", "Badnagar"),
            ("sunita badnagar se aayi", "Badnagar"),
            ("sunita badnagar se aai", "Badnagar"),
            ("sunita badnagar se aaya", "Badnagar"),
            ("sunita badnagar ki rehne wali hai", "Badnagar"),
            ("sunita badnagar ka rehne wala hai", "Badnagar"),
            ("सुनीता बडनगर से आई", "Badnagar"),
        ],
    )
    def test_village_forms(self, text: str, expected: str) -> None:
        assert values(text)["village"] == expected

    @pytest.mark.parametrize(
        "text",
        [
            "ram ka bp 120 by 80",
            "ram ke bachche ka vajan 3 kilo hai",
            "namaste ram, bp 120 by 80",
            "ram, bp 120 by 80",
            "namaste, ram, bp 120 by 80",
        ],
    )
    def test_names_outside_the_demo_list_are_kept(self, text: str) -> None:
        assert values(text)["name"] == "Ram"

    def test_a_devanagari_name_stays_in_devanagari(self) -> None:
        assert values("राम का बी पी 120 बाई 80")["name"] == "राम"

    def test_short_token_is_never_fuzzily_matched_to_a_name(self) -> None:
        """The Meena bug: \"me\" scored above the old threshold against \"Meena\"."""
        assert "name" not in values("kodariya me rehta hai")
        assert "name" not in values("me")
        assert "name" not in values("hai")
        assert "name" not in values("kya haal hai")

    def test_unknown_name_in_a_weak_position_is_not_invented(self) -> None:
        assert "name" not in values("someone said the bp is 120 by 80")


class TestBabyContextAndHindi:
    """A baby's age is not a pregnancy, and Hindi must work like English."""

    def test_ten_month_baby_is_a_baby_age(self) -> None:
        extraction = extract("10 mahine ka bachcha hai", TODAY)
        assert "pregnancy_months" not in extraction.candidates
        assert extraction.candidates["baby_age_days"].value == 300
        assert "baby_context_months" in extraction.candidates["baby_age_days"].notes

    def test_a_baby_sentence_does_not_name_the_patient_mahine(self) -> None:
        assert "name" not in values("10 mahine ka bachcha hai")
        assert "name" not in values("das mahine ka bachcha hai")

    def test_explicit_pregnancy_keeps_the_mothers_months(self) -> None:
        extraction = extract("सुनीता गर्भवती है, सात महीने", TODAY)
        assert extraction.candidates["pregnancy_months"].value == 7
        assert "baby_age_days" not in extraction.candidates

    def test_baby_years_become_days(self) -> None:
        extraction = extract("2 saal ka bachcha hai", TODAY)
        assert extraction.candidates["baby_age_days"].value == 730

    @pytest.mark.parametrize(
        ("text", "expected"),
        [
            ("10 mahine ka bachcha, doodh nahi pee raha", {"baby_age_days": 300}),
            ("बच्चे की उम्र दस महीने है, बुखार है", {"baby_age_days": 300}),
            ("राम के बच्चे का वजन पांच किलो है", {"baby_weight_kg": 5.0}),
            ("सुनीता का बीपी एक सौ चालीस बाई नब्बे है", {"bp": {"sys": 140, "dia": 90}}),
            ("सुनीता को सिरदर्द और चक्कर है", {"symptoms": ["headache", "dizziness"]}),
            ("बच्चा दूध नहीं पी रहा है", {"symptoms": ["not_feeding"]}),
            ("सुनीता के बच्चे को बुखार और उल्टी है", {"symptoms": ["fever", "vomiting"]}),
            ("sunita ko sir me dard hai", {"symptoms": ["headache"]}),
            (
                "sunita ka bp 140 by 90 hai, saans phool rahi hai",
                {"bp": {"sys": 140, "dia": 90}, "symptoms": ["fast_breathing"]},
            ),
            ("sunita ka bp १४० बाई ९०", {"bp": {"sys": 140, "dia": 90}}),
        ],
    )
    def test_hindi_and_hinglish_sentences(self, text: str, expected: dict[str, object]) -> None:
        got = values(text)
        for name, value in expected.items():
            assert got.get(name) == value, f"{name}={got.get(name)!r} for {text!r}"

    def test_baby_sentences_are_newborn_visits(self) -> None:
        assert extract("das mahine ka bachcha, bukhar hai", TODAY).visit_kind == "newborn"
