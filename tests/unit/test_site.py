"""The site's configuration, where Zensical itself says nothing about a mistake."""

import tomllib
from fnmatch import fnmatch
from pathlib import Path
from typing import TypedDict, cast

Nav = list[dict[str, "str | Nav"]]


class LlmsTxt(TypedDict):
    sections: dict[str, list[str]]


class Plugins(TypedDict):
    llmstxt: LlmsTxt


class Project(TypedDict):
    nav: Nav
    plugins: Plugins


CONFIG = (Path(__file__).parents[2] / "zensical.toml").read_text(encoding="utf-8")
PROJECT = cast("Project", tomllib.loads(CONFIG)["project"])


def _pages(nav: Nav) -> list[str]:
    found: list[str] = []
    for entry in nav:
        for value in entry.values():
            found += [value] if isinstance(value, str) else _pages(value)
    return found


def test_llms_txt_lists_every_page_of_the_navigation():
    patterns = [pattern for section in PROJECT["plugins"]["llmstxt"]["sections"].values() for pattern in section]

    missing = [page for page in _pages(PROJECT["nav"]) if not any(fnmatch(page, pattern) for pattern in patterns)]

    assert missing == []
