"""A fixed 60-case router set for the track-aware evaluation.

These are hand-written, seeded inputs with an expected care track. They are separate
from the 180 visit utterances: router accuracy is a routing question, not a field-score
question. No real patient data is used.
"""

from __future__ import annotations

ROUTER_CASES: tuple[tuple[str, str], ...] = (
    # ANC (20)
    ("Sunita 7 mahine ki garbhvati hai", "ANC"),
    ("7 mahine pregnant hai", "ANC"),
    ("LMP 5 March", "ANC"),
    ("ANC visit 2", "ANC"),
    ("antenatal checkup", "ANC"),
    ("गर्भवती है", "ANC"),
    ("सात महीने की गर्भवती", "ANC"),
    ("pregnancy 6 months", "ANC"),
    ("EDD agle mahine", "ANC"),
    ("prasav ke baad checkup", "ANC"),
    ("mahine 8", "ANC"),
    ("garbhavati ko BP 120 by 80", "ANC"),
    ("ANC me aayi hai", "ANC"),
    ("pregnancy check", "ANC"),
    ("paanch mahine", "ANC"),
    ("गर्भ की जाँच", "ANC"),
    ("ANC", "ANC"),
    ("antenatal", "ANC"),
    ("9 months pregnant", "ANC"),
    ("LMP yaad hai", "ANC"),
    # HBNC (20)
    ("bachcha 10 din ka hai", "HBNC"),
    ("newborn ka weight 2.8", "HBNC"),
    ("baby 7 days old", "HBNC"),
    ("HBNC visit", "HBNC"),
    ("नवजात बच्चा", "HBNC"),
    ("बच्चा 3 दिन का", "HBNC"),
    ("बच्चे को बुखार", "HBNC"),
    ("baby ko dudh", "HBNC"),
    ("navjat ki jaanch", "HBNC"),
    ("din ka bachcha", "HBNC"),
    ("HBNC day 3", "HBNC"),
    ("newborn", "HBNC"),
    ("बच्ची 14 दिन की", "HBNC"),
    ("bachchi 21 din", "HBNC"),
    ("शिशु का वजन", "HBNC"),
    ("days old baby", "HBNC"),
    ("hbnc", "HBNC"),
    ("बच्चा ठीक है", "HBNC"),
    ("newborn check", "HBNC"),
    ("baby 28 days", "HBNC"),
    # GENERAL (20)
    ("khansi 20 din", "GENERAL"),
    ("sugar 250", "GENERAL"),
    ("bukhar 102", "GENERAL"),
    ("BP 150 by 100", "GENERAL"),
    ("blood pressure high", "GENERAL"),
    ("cough 3 weeks", "GENERAL"),
    ("शुगर 210", "GENERAL"),
    ("खांसी", "GENERAL"),
    ("बुखार", "GENERAL"),
    ("बीपी 140 by 90", "GENERAL"),
    ("pressure check", "GENERAL"),
    ("general checkup", "GENERAL"),
    ("cough", "GENERAL"),
    ("sugar", "GENERAL"),
    ("fever", "GENERAL"),
    ("BP", "GENERAL"),
    ("khasi", "GENERAL"),
    ("शुगर", "GENERAL"),
    ("प्रेशर", "GENERAL"),
    ("रक्तचाप", "GENERAL"),
)
