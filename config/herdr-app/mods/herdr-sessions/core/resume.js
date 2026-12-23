// How an agent's session is started again after a reboot: the command line of a recreated pane, the
// line typed into a pane that survived, and which saved panes are due either. What the machine
// has (the platform, the user's shell, which sessions still exist) comes in as parameters.

import { getOr, isRecord } from "../shared/json.js";
import { descendsFrom } from "../shared/process-tree.js";
import { baseName } from "../shared/text.js";
import { isOtherProgram, OTHER_PROGRAMS, otherSessionOf } from "./other-programs.js";

/** @import { OtherProgram } from "./other-programs.js" */

/** @param {string | null | undefined} app Herdr's name of the program in a terminal @returns {boolean} */
const isAgent = (app) => app === "claude" || isOtherProgram(app);

/** A terminal reporting one of these is doing something; typing into it would answer or interrupt. */
const BUSY_STATES = new Set(["working", "blocked"]);

/**
 * @typedef {object} MachineEnv what the machine is, as far as a resume command depends on it
 * @property {string} platform "win32" or "windows" for Windows; anything else is Unix
 * @property {string | null} shell the user's login shell (`$SHELL`), if it has one
 */

/**
 * @param {string} platform
 * @returns {boolean}
 */
export function isWindows(platform) {
  return platform === "win32" || platform === "windows";
}

/** What an earlier restore put at the end of a pane's -Command script, once or, before 2026-12-22, once per restore. */
const EARLIER_RESUMES =
  /(?:(?:^|;)\s*(?:claude --resume |claude attach |codex resume |copilot --resume=|agy --conversation |cursor-agent --resume )[\w-]+\s*)+$/u;

/** The programs' own names on disk, where a shell's stands otherwise. */
const PROGRAM_FILES = new Set(["claude", "codex", "copilot", "agy", "cursor-agent"]);

/** In the command of a shell in which herdr-core itself goes on with the program that was lost. */
const HERDR_RESUMES = " __resume ";

/** @typedef {"claude" | OtherProgram} Program */

/**
 * @param {Program} program
 * @param {string} session
 * @returns {string} the command that goes on with it
 */
function resumeCommand(program, session) {
  return `${program === "claude" ? "claude --resume " : OTHER_PROGRAMS[program].resume}${session}`;
}

/**
 * @typedef {object} PaneSession
 * @property {Program} program
 * @property {string} session
 * @property {string | null} [cwd]
 * @property {unknown} [job] of a session in the background that the pane showed: the id `claude attach` takes
 */

/**
 * What a pane is to run.
 * @param {PaneSession} saved
 * @param {ReadonlySet<string>} jobs the ids of the background sessions that run now
 * @returns {string} for a background session that still runs, the command that shows it; else the one that goes on
 *   with the session in the pane
 */
function commandFor({ program, session, job }, jobs) {
  return typeof job === "string" && jobs.has(job) ? `claude attach ${job}` : resumeCommand(program, session);
}

/** @param {readonly { jobId?: string }[]} claude @returns {Set<string>} the ids of the background sessions that run */
export function jobsOf(claude) {
  return new Set(claude.flatMap(({ jobId }) => (jobId !== undefined && /^[\w-]+$/u.test(jobId) ? [jobId] : [])));
}

/** @param {SavedPane} pane @returns {PaneSession | undefined} the session it had */
function sessionOf(pane) {
  return pane.claude ? { ...pane.claude, program: "claude" } : otherSessionOf(pane.agent);
}

/**
 * The pane's own shell, going on with the session and staying a shell after the program exits. A pane that was
 * itself restored has the last restore's command in its saved argv, which this one takes the place of.
 * @param {readonly string[]} saved the pane's saved argv
 * @param {string} session
 * @param {MachineEnv} env
 * @param {string} [resume] the command, when it is not Claude Code's
 * @returns {string[]}
 */
export function resumeArgv(saved, session, env, resume = resumeCommand("claude", session)) {
  const [penultimate, last] = saved.slice(-2);
  if (saved.length >= 2 && penultimate?.toLowerCase() === "-command") {
    // PowerShell: keep Herdr's own -Command script (its prompt hook reports the folder).
    const own = (last ?? "").replace(EARLIER_RESUMES, "");
    return [...saved.slice(0, -1), own === "" ? resume : `${own}; ${resume}`];
  }
  if (isWindows(env.platform)) return ["pwsh", "-NoExit", "-Command", resume];
  // A pane can have been the agent itself, with no shell around it.
  const own = PROGRAM_FILES.has(baseName(saved[0] ?? "")) ? "" : saved[0];
  const shell = own || env.shell || "/bin/sh";
  return [shell, "-c", `${resume}; exec "${shell}"`];
}

/**
 * @param {string} path
 * @param {boolean} powershell
 * @returns {string} the path as one quoted word of that shell
 */
function quote(path, powershell) {
  return powershell ? `'${path.replaceAll("'", "''")}'` : `'${path.replaceAll("'", "'\\''")}'`;
}

/**
 * What to type into a live shell to resume a session in its folder.
 * @param {readonly string[]} argv the shell's argv, which says whether it is PowerShell
 * @param {string | null | undefined} cwd
 * @param {string} session
 * @param {MachineEnv} env
 * @param {string} [resume] the command, when it is not Claude Code's
 * @returns {string}
 */
export function resumeLine(argv, cwd, session, env, resume = resumeCommand("claude", session)) {
  const exe = argv.length > 0 ? baseName(argv[0] ?? "").toLowerCase() : "";
  const powershell = exe.startsWith("pwsh") || exe.startsWith("powershell") || (exe === "" && isWindows(env.platform));
  if (!cwd) return resume;
  if (powershell) return `Set-Location -LiteralPath ${quote(cwd, true)}; ${resume}`;
  return `cd ${quote(cwd, false)} && ${resume}`;
}

/**
 * @typedef {object} SavedPane a pane as a snapshot holds it
 * @property {string} [direction]
 * @property {string | null} [terminal]
 * @property {string[] | null} [argv]
 * @property {string | null} [cwd]
 * @property {{ session: string, cwd?: string | null, job?: unknown } | null} [claude]
 * @property {unknown} [agent] the session of another program, as core/other-programs.js reads it
 */

/**
 * @typedef {object} LiveTerminal
 * @property {string} address
 * @property {string} [state]
 * @property {number | string | null} [pid]
 * @property {string[] | null} [argv]
 * @property {{ app?: string | null, state?: string | null } | null} [status]
 * @property {{ argv?: string[] | null } | null} [foreground]
 */

/**
 * For a space that survived the reboot: (terminal, text to type, description) per pane whose saved
 * session can be resumed where it was.
 *
 * Terminal addresses survive a reboot (herdr-core recovers a kept terminal as a shell with the same
 * address), so a saved pane is matched to its live terminal by address. Typing into the surviving
 * pane keeps the splits at their sizes, which recreating the space could not. A pane is skipped when
 * its terminal is gone, it reports a busy status, any agent runs in it, herdr-core is bringing its program
 * back itself, the session is running anywhere, or the session's file is gone.
 * @param {{ tabs?: readonly { panes?: readonly SavedPane[] }[] }} space
 * @param {readonly LiveTerminal[]} terminals
 * @param {readonly { pid: number | string, sessionId: string, jobId?: string }[]} claude the running sessions
 * @param {ReadonlyMap<number, number>} parents
 * @param {(session: string) => boolean} hasTranscript
 * @param {MachineEnv} env
 * @param {ReadonlySet<string>} [others] the ids of the running sessions of other programs
 * @returns {[string, string, string][]}
 */
export function resumesInPlace(space, terminals, claude, parents, hasTranscript, env, others = new Set()) {
  const live = new Map(terminals.filter((t) => t.state === "live").map((t) => [t.address, t]));
  const running = new Set([...claude.map((s) => s.sessionId), ...others]);
  const jobs = jobsOf(claude);
  /** @type {[string, string, string][]} */
  const out = [];
  for (const tab of space.tabs ?? []) {
    for (const pane of tab.panes ?? []) {
      const session = sessionOf(pane);
      const t = live.get(pane.terminal ?? "");
      if (!session || t === undefined) continue;
      const sid = session.session;
      const command = commandFor(session, jobs);
      const starts = command === resumeCommand(session.program, sid);
      if (starts && (running.has(sid) || !hasTranscript(sid))) continue;
      if (BUSY_STATES.has(t.status?.state ?? "") || isAgent(t.status?.app)) continue;
      if (t.foreground?.argv?.some((word) => word.includes(HERDR_RESUMES))) continue;
      const pid = Number(t.pid ?? 0);
      if (pid && claude.some((s) => descendsFrom(Number(s.pid), pid, parents))) continue;
      const line = resumeLine(t.argv ?? [], session.cwd || pane.cwd, sid, env, command);
      out.push([t.address, line, command]);
      running.add(sid); // two panes can have shown one session, which must not run twice
    }
  }
  return out;
}

/**
 * Folder, argv (null: Herdr's default shell) and a description for recreating one pane. A session it starts is
 * added to `running`, so that a second pane does not start it again.
 * @param {SavedPane} pane
 * @param {Set<string>} running the session ids that are running
 * @param {(session: string) => boolean} hasTranscript
 * @param {MachineEnv} env
 * @param {ReadonlySet<string>} [jobs] the ids of the background sessions that run now
 * @returns {[string | null, string[] | null, string]}
 */
export function paneLaunch(pane, running, hasTranscript, env, jobs = new Set()) {
  const session = sessionOf(pane);
  const command = session && commandFor(session, jobs);
  const shows = session && command !== resumeCommand(session.program, session.session);
  if (session && command && (shows || (!running.has(session.session) && hasTranscript(session.session)))) {
    running.add(session.session);
    const argv = resumeArgv(pane.argv ?? [], session.session, env, command);
    return [session.cwd || pane.cwd || null, argv, command];
  }
  if (session) {
    const why = running.has(session.session) ? "still running" : "no transcript";
    const name = session.program === "claude" ? "Claude" : OTHER_PROGRAMS[session.program].name;
    return [pane.cwd ?? null, null, `shell (${name} session ${session.session} ${why})`];
  }
  return [pane.cwd ?? null, null, "shell"];
}

/**
 * How many things restore would do: lost spaces to recreate plus sessions to resume in place.
 * @param {{ spaces: readonly { id?: unknown, tabs?: readonly { panes?: readonly SavedPane[] }[] }[] }} snap
 * @param {{ value?: { spaces?: unknown } | null }} doc herdr-core's layout document now
 * @param {readonly LiveTerminal[]} terminals
 * @param {readonly { pid: number | string, sessionId: string, jobId?: string }[]} claude
 * @param {ReadonlyMap<number, number>} parents
 * @param {(session: string) => boolean} hasTranscript
 * @param {MachineEnv} env
 * @param {ReadonlySet<string>} [others] the ids of the running sessions of other programs
 * @returns {number}
 */
export function pendingWork(snap, doc, terminals, claude, parents, hasTranscript, env, others = new Set()) {
  const existing = spaceIds(doc);
  let count = 0;
  for (const space of snap.spaces) {
    if (existing.has(String(space.id))) {
      count += resumesInPlace(space, terminals, claude, parents, hasTranscript, env, others).length;
    } else if ((space.tabs ?? []).some((tab) => (tab.panes ?? []).some((pane) => hasOwnTerminal(pane)))) {
      count += 1;
    }
  }
  return count;
}

/**
 * @param {{ value?: { spaces?: unknown } | null }} doc
 * @returns {Set<string>} the ids of the spaces the layout has now
 */
export function spaceIds(doc) {
  const spaces = doc.value?.spaces;
  return new Set((Array.isArray(spaces) ? spaces : []).filter(isRecord).map((space) => String(getOr(space, "id", ""))));
}

/**
 * @param {Record<string, unknown>} pane
 * @returns {boolean} whether the pane held a terminal (as against a mod)
 */
export function hasOwnTerminal(pane) {
  return Object.hasOwn(pane, "terminal");
}
