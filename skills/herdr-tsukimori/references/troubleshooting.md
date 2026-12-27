# Troubleshooting and known limits

## Windows notes

- **Ctrl+Alt is AltGr** on Windows, so avoid Ctrl+Alt key bindings if you type characters with
  AltGr.
- **Herdr's background server keeps its PATH.** Restarting the window doesn't restart
  `herdr-core.exe serve`, so new terminals still get the PATH from when it started, and so do the
  programs a mod runs. For a new PATH entry: quit Herdr, end `herdr-core.exe` in Task Manager (this
  ends every running terminal and agent), start Herdr again.
- **A restart can delete every space** (herdr-core 0.1.22, seen 2026-11-28; on 2026-11-30 the same
  version kept every space, with the same terminal addresses, across a Start-menu restart, and on
  2026-12-23 herdr-core 0.1.23 kept all 7, with all 16 Claude Code sessions running again each in its
  space, so it doesn't happen every time). A terminal with `keep` should come back after a reboot as a shell in
  its last folder. But Windows shutdown ends the shells so that the core records them as normal
  exits (`exited`, exit code 1, in `%LOCALAPPDATA%\herdr-core\default\terminals.json`) rather than
  as lost. A normal exit closes the pane, an empty tab closes, and so does its space. The mods
  aren't involved: the exits are in the core's own records, all within seconds of the shutdown
  starting. herdr-sessions brings them back. `hc server stop` before a restart, from a terminal
  outside Herdr, may also keep them ("parks kept terminals; next core start gives them shells",
  `hc --help`); not tested across a real reboot.

## Known limits

- **Only github.com** is asked for pull requests by the Tsukimori sidebar. GitHub Enterprise and
  GitLab remotes get no badge, and `GH_HOST` doesn't change that.
- **The session panel shows Claude Code, Codex, Copilot and Antigravity.** For another program it
  says that it cannot read its sessions, and herdr-sessions does not bring them back.
