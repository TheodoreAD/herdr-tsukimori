# What a Herdr mod can and cannot do, as measured

The measurements the per-OS commands in `config/herdr-app/shared/os-commands.js` rest on. They were
taken on 2026-12-21, before the mods' Python helpers were ported to JavaScript, through a real mod
on Windows 11 (herdr-app 0.1.21) and with plain commands in WSL Ubuntu 24.04. macOS is from
documentation. The probe mod was thrown away, so this page is the record. How to probe again is in
the `herdr-mods-taudelta` skill in [agent-skills](https://github.com/TheodoreAD/agent-skills).

**What they decided: the helpers became JavaScript.** Each need is one small command per operating
system, so a mod needs no Python and no compiled program.

## What each command costs

| **Need**                    | **Windows (`powershell.exe`)**                           | **Linux and WSL**            | **Measured on Windows** |
| --------------------------- | -------------------------------------------------------- | ---------------------------- | ----------------------- |
| **size and time of a file** | `[IO.FileInfo]`, after an `Exists` test                  | `stat -c`                    | 125 to 160 ms           |
| **read from byte N**        | `[IO.File]::Open` with a share mode, then `Seek`         | `tail -c +<N+1>`             | about 130 ms            |
| **the process table**       | `Get-CimInstance Win32_Process`                          | `ps`                         | 430 to 740 ms           |
| **list a folder by time**   | `Get-ChildItem`, sorted by `LastWriteTimeUtc`; not built | `stat` and `sort`; not built | about 200 ms, 30 files  |

- **Windows uses PowerShell 5.1** (`powershell.exe`), which every Windows 11 has. `pwsh` is an
  install of the user's own and starts more slowly. Git's `stat`, `tail` and `ps` are there only
  when Git's folder is on the PATH, where Windows' own `sort` and `find` hide Git's.
- **Most reads no longer use the read from byte N.** The mods read a transcript with Herdr's own
  `hc file read`; `readFromCommand` is for a file that `hc` will not read.
- **`exec` does not block the window.** A 50 ms timer kept ticking through a call of 4.3 s, with a
  largest gap of 74 ms, and `herdr-app status` answered as fast during the call. How smooth
  animations stayed was inferred, not looked at.
- **At one call every 10 s**, the process table takes 1 to 7 % of one core and the others under 2 %.

## Traps, each one met

- **`exec` cuts its output at 8 MiB and still exits 0.** Read in pieces well under that.
- **Continue a read at a line break.** An offset inside a character of several bytes gives a U+FFFD
  first. Keep the offset after the last `\n` that was read, not the length of the file.
- **Open a file with the share mode `ReadWrite,Delete`.** `[IO.File]::OpenRead` fails while Claude
  Code holds the transcript open.
- **A missing file answers exit 0 and a time in 1601**, unless the script tests `Exists` first.
- **Set `[Console]::OutputEncoding` to UTF-8 without a BOM** in a script that prints a name, or an
  accented letter comes back as U+FFFD. Raw bytes are not affected.
- **Use single quotes inside the `-Command` text**, and double any `'` in a path. A command line
  over about 40,000 characters is refused.
- **`readTextFile` refuses a file over 1 MiB**, and `fs.readFile` of 20 MB stops the script's timer
  for about 0.25 s. The largest transcript found was 516 MB, so none may be read whole.

## What the engine lacks

Herdr runs a mod on QuickJS (`rquickjs` over `quickjs-jit`, in its `Cargo.toml`) with modules like
Node's, not on V8.

- **Not there**: `TextDecoder`, `TextEncoder`, `Intl` and `setTimeout`. Dates and numbers are
  formatted by hand (`shared/iso-time.js`, `shared/text.js`).
- **There**: `Buffer`, `atob`, `btoa`, `crypto`, `fetch`, `URL` and `performance`.
- **`process` has `run`, `exit`, `nextTick`, `platform` and `arch`**, and no pid, parent or start
  time. `hc get <terminal> --json` gives a terminal's pid; `hc ls` does not.
- **`fs/promises` writes only under `~/.config/herdr-app`.** A `capabilities.fs.write` list in
  `mod.json` changed nothing.
- **A mod cannot import from outside its folder**, neither `../../shared/x.js` nor another mod's
  file: "resolves outside the application directory". So shared code is copied into each mod by
  `inv herdr.sync-shared`.
- **A mod runs only when a layout places it.** `herdr-app check` draws it once and runs no
  asynchronous code, but its `init` does run, so side effects wait behind `checking()`.

A test on Node therefore proves the logic and not the engine. The golden tests of the `core/`
modules run on QuickJS and QuickJS-ng too (`tests/herdr_mods/quickjs-runner.js`).

## Not verified

- Any of this on Linux or macOS with Herdr running. The macOS commands are tested as text only.
- Reading `/proc` from a mod.
- A Windows machine without Git. The commands avoid Git's tools, but the one they were tried on had
  them on its PATH.
