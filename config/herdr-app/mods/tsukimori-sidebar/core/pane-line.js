// What the line over a pane says: which session this is, in the words of the sidebar's row for it, and its
// folder where that says something. What the session does and costs is said elsewhere, once.

import { agentLabel, cleanTitle, leadPane, rowName } from "./agents.js";

/** @import { AgentFacts, PaneFacts, SpaceFacts } from "./agents.js" */

/**
 * @param {string} path
 * @returns {string} with forward slashes and none at the end
 */
function plain(path) {
  const forward = path.replaceAll("\\", "/");
  return forward.length > 1 ? forward.replace(/\/+$/u, "") : forward;
}

/**
 * @param {string} path
 * @returns {string} what two spellings of one folder share: Windows does not tell upper case from lower
 */
function spelling(path) {
  return /^[a-z]:/iu.test(path) ? path.toLowerCase() : path;
}

/**
 * @param {string} path
 * @param {string} folder
 * @returns {string | null} the path from the folder on, "" for the folder itself, null outside it
 */
function within(path, folder) {
  const inner = plain(path);
  const outer = plain(folder);
  if (outer === "") return null;
  if (spelling(inner) === spelling(outer)) return "";
  return spelling(inner).startsWith(`${spelling(outer)}/`) ? inner.slice(outer.length + 1) : null;
}

/**
 * @param {string} path
 * @param {string} home the user's home folder
 * @returns {string} the path, with the home folder as `~`
 */
export function shortFolder(path, home) {
  const rest = within(path, home);
  if (rest === null) return plain(path);
  return rest === "" ? "~" : `~/${rest}`;
}

/**
 * The folder of a session, for a line that names its space already.
 * @param {string} path
 * @param {string} spaceFolder
 * @param {string} home
 * @returns {string} nothing in the space's own folder, a path from there inside it, else the short path
 */
export function strayFolder(path, spaceFolder, home) {
  return within(path, spaceFolder) ?? shortFolder(path, home);
}

/**
 * @typedef {object} PaneLineInput
 * @property {PaneFacts & { cwd: string | null, name: string | null }} pane
 * @property {readonly PaneFacts[]} panes
 * @property {readonly AgentFacts[]} agents
 * @property {readonly (SpaceFacts & { folder: string })[]} spaces
 * @property {string} home
 * @property {"tab" | "title"} nameBy the setting `agentName`
 */

/**
 * @typedef {object} PaneLine
 * @property {{ id: string, name: string } | null} space
 * @property {AgentFacts | null} agent the session in the pane, when it is one
 * @property {string} name
 * @property {string} detail its folder; empty where the line says it already
 */

/**
 * @param {PaneLineInput} input
 * @returns {PaneLine}
 */
export function paneLine({ pane, panes, agents, spaces, home, nameBy }) {
  const space = spaces.find((one) => one.tabs.some((tab) => tab.id === pane.tab)) ?? null;
  const tab = space?.tabs.find((one) => one.id === pane.tab);
  const agent = agents.find((one) => one.pane === pane.pane) ?? null;
  const cwd = pane.cwd ?? "";
  if (agent !== null) {
    const together = agents.filter((one) => one.tab === agent.tab).length > 1;
    const label = agentLabel(agent, tab, together, panes);
    return {
      space,
      agent,
      // Side by side in one tab, only what each does tells them apart.
      name: pane.name ?? (together ? label : rowName(agent, label, nameBy)),
      detail: cwd === "" ? "" : strayFolder(cwd, space?.folder ?? "", home),
    };
  }
  // A mod's pane, such as a diff, draws a row of its own that says which file.
  if (pane.terminal === null) return { space, agent, name: pane.name ?? pane.title, detail: "" };
  const folder = cwd === "" ? "" : shortFolder(cwd, home);
  const lead = leadPane(pane.tab, panes);
  const program = pane.program?.name ?? "";
  const named =
    pane.name ??
    (tab?.named === true && lead?.pane === pane.pane && tab.name !== program
      ? tab.name
      : pane.program?.shell === false
        ? cleanTitle(pane.title) || program
        : null);
  return { space, agent, name: named ?? (folder || program || "shell"), detail: named === null ? "" : folder };
}
