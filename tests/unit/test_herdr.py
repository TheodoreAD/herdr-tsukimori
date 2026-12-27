"""Unit tests for tasks/herdr.py: which files it deploys and where, and that this repo's themes can be read.

Everything runs under tmp_path or reads the repository's own files; nothing writes into the home directory
and none of it needs Herdr installed (`test_herdr_deployed_mods.py` is the one that loads the mods in the
app's own engine).
"""

import json
from pathlib import Path
from typing import cast, override

import pytest
from invoke import Context, Result
from invoke.exceptions import Exit

from tasks import deploy, herdr

_RESTART = "herdr-app do app.restart"


@pytest.fixture
def app_home(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Path:
    home = tmp_path / "herdr-app"
    (home / "mods").mkdir(parents=True)
    monkeypatch.setattr(herdr, "APP_HOME", home)
    monkeypatch.setattr(herdr, "MODS_DIR", home / "mods")
    return home


def _deploy_all() -> None:
    for managed in herdr.managed_files():
        _ = deploy.deploy(managed)


def test_the_layout_is_seeded_once_and_an_edit_made_in_the_app_is_kept(app_home: Path) -> None:
    _deploy_all()
    layout = app_home / "layouts" / "estro.json"
    layout.write_text('{"edited": true}\n', encoding="utf-8")

    _deploy_all()

    assert layout.read_text(encoding="utf-8") == '{"edited": true}\n'


def test_an_own_mod_is_copied_over_again_when_its_source_changes(app_home: Path) -> None:
    _deploy_all()
    main = app_home / "mods" / "tsukimori-toolbar" / "main.js"
    main.write_text("// edited on the machine\n", encoding="utf-8")

    _deploy_all()

    assert main.read_bytes() == (herdr._REPO_ROOT / "config/herdr-app/mods/tsukimori-toolbar/main.js").read_bytes()


def test_deploying_what_is_already_there_changes_nothing(app_home: Path) -> None:
    _deploy_all()

    assert [deploy.deploy(managed) for managed in herdr.managed_files()].count(True) == 0


def test_this_repos_themes_are_put_where_herdr_lists_them(app_home: Path) -> None:
    _deploy_all()

    assert sorted(p.name for p in (app_home / "themes").iterdir()) == ["tsukimori-mist.json", "tsukimori.json"]


def test_reload_mod_checks_the_folder_it_wrote_when_the_home_has_a_space_in_it(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    mods = tmp_path / "a home" / "mods"
    monkeypatch.setattr(herdr, "MODS_DIR", mods)
    ran: list[str] = []

    class Recorder(Context):
        @override
        def run(self, command: str, **kwargs: object) -> Result:
            ran.append(command)
            return Result(stdout='{"errors": []}')

    herdr.reload_mod(Recorder(), mod="tsukimori-forest")

    assert (mods / "tsukimori-forest" / "main.js").is_file()
    assert f'herdr-app check "{mods / "tsukimori-forest"}"' in ran


def _contrast(a: str, b: str) -> float:
    """WCAG 2 contrast ratio of two `#rrggbb` colours."""

    def luminance(colour: str) -> float:
        channels = [int(colour[i : i + 2], 16) / 255 for i in (1, 3, 5)]
        r, g, b = [c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in channels]
        return 0.2126 * r + 0.7152 * g + 0.0722 * b

    light, dark = sorted((luminance(a), luminance(b)), reverse=True)
    return (light + 0.05) / (dark + 0.05)


_THEME_FILES = sorted((herdr._REPO_ROOT / herdr._THEMES).glob("*.json"))


@pytest.mark.parametrize("path", _THEME_FILES, ids=[p.stem for p in _THEME_FILES])
def test_theme_text_is_readable_on_its_background(path):
    """`minimum_contrast` is 1, so Herdr rescues no colour a theme gets wrong. 0 and 7 (15 on a
    light theme) are the backdrop colours of each appearance and are not text."""
    theme = cast(dict[str, object], json.loads(path.read_text(encoding="utf-8")))
    ansi = cast(list[str], theme["ansi"])
    colours = cast(dict[str, str], theme["colors"])
    background = cast(str, theme["background"])

    assert len(ansi) == 16
    assert _contrast(cast(str, theme["foreground"]), background) >= 7
    for index in (*range(1, 7), *range(8, 15)):
        assert _contrast(ansi[index], background) >= 3, f"ansi{index}"
    for name in ("muted", "dim"):
        assert _contrast(colours[name], colours["chrome"]) >= 3, name


def test_every_deployed_source_is_in_the_repo() -> None:
    for managed in herdr.managed_files():
        assert managed.src.is_file()


def test_the_toolbar_is_deployed_whole() -> None:
    """The layout's bar is this repo's own mod, which every run deploys with its icons."""
    files = herdr.managed_files()
    deployed = {m.path.relative_to(herdr.MODS_DIR).as_posix() for m in files if herdr.MODS_DIR in m.path.parents}

    assert {"tsukimori-toolbar/mod.json", "tsukimori-toolbar/main.js", "tsukimori-toolbar/icons/plus.svg"} <= deployed
    assert "tsukimori-toolbar" in herdr.own_mod_names()
    layout = (herdr._REPO_ROOT / "config" / "herdr-app" / "layouts" / "estro.json").read_text(encoding="utf-8")
    assert '"mod": "tsukimori-toolbar"' in layout
    assert "better-tabs" not in layout


def test_the_status_bar_is_the_session_panels_and_takes_the_old_bars_place() -> None:
    """The layout places the session panel twice, as the panel and as the bar across the bottom."""
    layout = (herdr._REPO_ROOT / "config" / "herdr-app" / "layouts" / "estro.json").read_text(encoding="utf-8")

    assert layout.count('"mod": "session-panel"') == 2
    assert layout.count('"view": "status"') == 1
    assert "workspace-status" not in layout


def test_the_sidebar_is_deployed_whole_with_the_spirit() -> None:
    """The layout's top row, lists, footer and panel toggle are this repo's own mod, which every run deploys with
    its icons and the shared spirit beside its views."""
    files = herdr.managed_files()
    deployed = {m.path.relative_to(herdr.MODS_DIR).as_posix() for m in files if herdr.MODS_DIR in m.path.parents}

    assert {
        "tsukimori-sidebar/mod.json",
        "tsukimori-sidebar/main.js",
        "tsukimori-sidebar/icons/pull-request.svg",
        "tsukimori-sidebar/views/creature.js",
    } <= deployed
    assert "tsukimori-sidebar" in herdr.own_mod_names()
    assert not (herdr._REPO_ROOT / "config" / "herdr-app" / "additions").exists()
    layout = (herdr._REPO_ROOT / "config" / "herdr-app" / "layouts" / "estro.json").read_text(encoding="utf-8")
    assert layout.count('"mod": "tsukimori-sidebar"') == 4
    assert "better-sidebar" not in layout


def _herdr(ran: list[str], behind: str = "0") -> Context:
    """Stands in for git and the app, and keeps what was asked of them."""

    class Recorder(Context):
        @override
        def run(self, command: str, **kwargs: object) -> Result:
            ran.append(command)
            return Result(stdout=behind if "rev-list" in command else '{"errors": []}')

    return Recorder()


def test_reload_mods_copies_nothing_where_a_font_would_need_a_restart(app_home: Path) -> None:
    _deploy_all()
    old = [
        app_home / "mods" / "tsukimori-forest" / "fonts" / "tsukimori-spirits-10.ttf",
        app_home / "mods" / "session-panel" / "main.js",
    ]
    for path in old:
        _ = path.write_text("old", encoding="utf-8")
    ran: list[str] = []

    with pytest.raises(Exit, match=r"nothing copied: tsukimori-spirits-10\.ttf needs a restart"):
        herdr.reload_mods(_herdr(ran))

    assert [path.read_text(encoding="utf-8") for path in old] == ["old", "old"]
    assert ran == []


def test_reload_mods_takes_what_differs_and_restarts_only_for_a_font(app_home: Path) -> None:
    first: list[str] = []
    herdr.reload_mods(_herdr(first), restart=True)
    changed_later = app_home / "mods" / "session-panel" / "main.js"
    _ = changed_later.write_text("old", encoding="utf-8")
    second: list[str] = []
    herdr.reload_mods(_herdr(second), restart=True)

    assert _RESTART in first  # a new machine gets the fonts
    assert [c for c in second if "herdr-app check" in c] == [f'herdr-app check "{app_home / "mods" / "session-panel"}"']
    assert _RESTART not in second
    assert changed_later.read_text(encoding="utf-8") != "old"
    assert not (app_home / "layouts").exists()  # a layout is a person's own


def test_reload_mods_says_when_it_is_behind(app_home: Path, capsys: pytest.CaptureFixture[str]) -> None:
    herdr.reload_mods(_herdr([], behind="3"), restart=True)

    assert "3 commits behind origin/develop:" in capsys.readouterr().out
