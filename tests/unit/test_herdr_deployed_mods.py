"""This repo's own Herdr mods, deployed the way `inv herdr.reload-mod` deploys them, then checked by
the real `herdr-app check`.

What a deploy of this repo's own files produces is what the app loads: the synced `shared/` copies, the
spirit copied in beside the views, the `mod.json`. A mod that passes the Node tests can still fail here
(a module the engine cannot resolve, a file the deploy left out), so this is the one test that loads the
deployed folder in Herdr's own engine. Skipped where `herdr-app` is not installed."""

import shutil
import subprocess
from collections.abc import Iterator
from pathlib import Path

import pytest

from tasks import deploy, herdr

pytestmark = pytest.mark.skipif(shutil.which("herdr-app") is None, reason="herdr-app is not installed")

ANSWER_SECONDS = 30
ATTEMPTS = 3
# Killed checks that may still be going. Python warns about a process that is dropped while it runs, and this
# suite makes a warning a failure, so they are kept.
_killed: list[subprocess.Popen[bytes]] = []


@pytest.fixture(scope="module")
def deployed(tmp_path_factory: pytest.TempPathFactory) -> Iterator[Path]:
    """A scratch app home with this repo's files deployed into it; the real one is never touched."""
    home = tmp_path_factory.mktemp("herdr-app")
    (home / "mods").mkdir()
    with pytest.MonkeyPatch.context() as patch:
        patch.setattr(herdr, "APP_HOME", home)
        patch.setattr(herdr, "MODS_DIR", home / "mods")
        for managed in herdr.managed_files():
            _ = deploy.deploy(managed)
        yield home


def _app_check(mod: Path, output: Path) -> tuple[int, str]:
    """The exit code and the words of `herdr-app check`, which answers in about a second.

    On Windows a check now and then says nothing and does not end, whichever mod it was given (seen three
    times on 2026-12-22, with other work running on the machine; the cause was not found, and the same check
    passes when started again). Even killed, such a process can take minutes to go. So a check that gives
    no answer is started again, and nothing waits for the dead one: its output goes to a file, because a
    pipe would be held open until it is gone.

    One answer is asked for again too: `interrupted`, a render cut off at about 50 ms of wall clock, which
    a starved machine does to any mod. A mod that is too slow by itself is cut off every time."""
    for attempt in range(ATTEMPTS):
        said = output / f"check-{mod.name}-{attempt}.txt"
        with said.open("wb") as sink:
            process = subprocess.Popen(["herdr-app", "check", str(mod)], stdout=sink, stderr=sink)
        try:
            code = process.wait(timeout=ANSWER_SECONDS)
        except subprocess.TimeoutExpired:
            process.kill()
            _killed.append(process)
            continue
        words = said.read_text(encoding="utf-8")
        if not words.startswith("interrupted") or attempt == ATTEMPTS - 1:
            return code, words
    pytest.fail(f"herdr-app check gave no answer in {ANSWER_SECONDS} s, {ATTEMPTS} times")


def error_lines(said: str) -> list[str]:
    """The lines of a check's output that count as errors.

    On Linux a passing check also prints notices that say nothing about the mod: one from `zbus`, its D-Bus
    library, where no desktop portal runs, and Mesa's where there is no graphics card to drive, as in WSL."""
    return [
        line
        for line in said.splitlines()
        if "error" in line.lower()
        and not ("zbus::proxy:" in line and "org.freedesktop.DBus.Error.ServiceUnknown:" in line)
        and not line.startswith("MESA: error:")
    ]


def test_notices_of_linux_are_no_errors_and_the_rest_are() -> None:
    notices = (
        "WARN  zbus::proxy: Failed: org.freedesktop.DBus.Error.ServiceUnknown: The name is not provided\n"
        "libEGL warning: egl: failed to create dri2 screen\n"
        "MESA: error: ZINK: failed to choose pdev\n"
    )

    assert error_lines(f"{notices}check passed: /mods/a") == []
    assert error_lines(f"{notices}SyntaxError: unexpected token") == ["SyntaxError: unexpected token"]


@pytest.mark.parametrize("mod", herdr.own_mod_names())
def test_a_deployed_own_mod_passes_herdr_apps_own_check(deployed: Path, tmp_path: Path, mod: str) -> None:
    code, said = _app_check(deployed / "mods" / mod, tmp_path)

    assert code == 0, said
    assert error_lines(said) == [], said
