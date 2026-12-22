// The names this mod keeps things under: Herdr's shared values (which other mods can read) and this
// machine's local storage (which nothing else reads). Gathered here so a rename is one edit, and so the
// one place that still reads the upstream mod's projects is easy to find and to delete.

/** The projects the list is cut into, shared so the agents list can group by them. */
export const PROJECTS_KEY = "tsukimori-sidebar.projects";
/** What the upstream mod kept its projects under: read once, never written, so existing projects carry over. */
export const UPSTREAM_PROJECTS_KEY = "better-sidebar.projects";
/** The list's chosen tab: "spaces" or "agents". The top row and the lists both read it. */
export const TAB_KEY = "tsukimori-sidebar.tab";
/** When a new project was last asked for, epoch ms: the menu writes it, the list opens a name field. */
export const NEW_PROJECT_KEY = "tsukimori-sidebar.new-project";
/** The spaces list's chosen order: "manual" or "recent". */
export const SPACES_SORT_KEY = "tsukimori-sidebar.spaces-sort";
/** The agents list's chosen grouping. */
export const AGENTS_SORT_KEY = "tsukimori-sidebar.agents-sort";
/** The main space of each space, for grouping the agents list. */
export const PARENTS_KEY = "tsukimori-sidebar.space-parents";
/** When each agent last changed state. The lists write it and the line over a pane reads it; local storage would
 * not do, because Herdr keeps one for each set of props. */
export const AGENT_CHANGES_KEY = "tsukimori-sidebar.agent-changes";
/** The colour of each space. Herdr's own menus read this key, so it keeps Herdr's name. */
export const COLOURS_KEY = "space.colors";
/** What panes of mods published as their head icon (read here, written by the mods). */
export const PANE_HEADS_KEY = "pane-heads";
/** The icon each mod published (read here, written by the mods). */
export const MOD_ICONS_KEY = "mod-icons";

/** What the session in each terminal runs on, by address (read here, written by herdr-sessions). */
export const AGENT_MODELS_KEY = "tsukimori.agent-models";

/** The subagents that run in each agent's session, by address (read here, written by herdr-sessions). */
export const SUBAGENTS_KEY = "tsukimori.subagents";
/** The addresses of the agents in the order the lists draw them (read by session-panel's status bar). */
export const AGENT_ORDER_KEY = "tsukimori-sidebar.agent-order";
/** The questions agents put on the user's list (read here, written by herdr-sessions). */
export const QUESTIONS_KEY = "tsukimori.questions";
/** What the spirits are dealt by: the forest mod changes it at a shake of the seed spirit (read here). */
export const SPIRIT_SALT_KEY = "tsukimori.spirit-salt";

/** Local storage: when each tab last changed state. */
export const CHANGES_KEY = "changes";
/** Local storage: where the lists kept the agents' changes before they were shared. Read once, so ages carry over. */
export const OLD_AGENT_CHANGES_KEY = "agent-changes";
/** Local storage: the machines whose group is folded. */
export const FOLDED_MACHINES_KEY = "machines-folded";
/** Local storage: the tab the `lists` view kept before the choice was shared. Read once. */
export const LISTS_TAB_KEY = "lists-tab";
