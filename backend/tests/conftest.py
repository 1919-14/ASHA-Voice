"""Keep the legacy API tests unscoped unless an auth test opts in.

The production images set ASHA_REQUIRE_AUTH=1. Setting it to 0 here means the old
records tests continue to exercise the legacy owner without needing a login.
"""

from __future__ import annotations

import pytest


@pytest.fixture(autouse=True)
def _auth_off_by_default(monkeypatch):
    monkeypatch.setenv("ASHA_REQUIRE_AUTH", "0")
