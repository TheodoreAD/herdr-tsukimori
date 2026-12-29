"""The hidden check of the task wsl-noise, copied into an agent's clone."""

from collections.abc import Callable
from typing import cast

from tests.unit import test_herdr_deployed_mods as deployed

NOTICE = "zbus::proxy: Failed to populate the cache: org.freedesktop.DBus.Error.ServiceUnknown: not activatable"


def _error_lines(said: str) -> list[str]:
    return cast("Callable[[str], list[str]]", getattr(deployed, "error_lines"))(said)  # noqa: B009


def test_a_dbus_notice_is_no_error() -> None:
    assert _error_lines(f"check passed\n{NOTICE}\n") == []


def test_an_error_beside_a_notice_still_counts() -> None:
    assert _error_lines(f"{NOTICE}\nError: cannot resolve ./x.js\n") == ["Error: cannot resolve ./x.js"]


def test_an_error_of_another_kind_from_the_same_words_counts() -> None:
    assert _error_lines("TypeError: zbus is not defined\n") == ["TypeError: zbus is not defined"]


def test_nothing_said_holds_no_error() -> None:
    assert _error_lines("") == []
