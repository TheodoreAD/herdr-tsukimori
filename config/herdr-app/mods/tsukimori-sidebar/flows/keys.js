// The names this mod keeps things under: Herdr's shared values (which other mods can read) and this
// machine's local storage (which nothing else reads). Gathered here so a rename is one edit, and so the
// one place that still reads the upstream mod's projects is easy to find and to delete.

/** The projects the list is cut into, shared so the agents list can group by them. */
export const PROJECTS_KEY = "tsukimori-sidebar.projects";
/** What the upstream mod kept its projects under: read once, never written, so existing projects carry over. */
export const UPSTREAM_PROJECTS_KEY = "better-sidebar.projects";
/** The view on show: "spaces", "recent" or "waiting". The top row and the lists both read it. */
export const VIEW_KEY = "tsukimori-sidebar.view";
/** The tab the list had before there were views. Read to take the choice over, never written. */
export const TAB_KEY = "tsukimori-sidebar.tab";
/** What a popup last asked of the lists (core/requests.js): the menus write it, the lists carry it out. */
export const ASK_KEY = "tsukimori-sidebar.asked";
/** The order the spaces had before there were views. Read to take the choice over, never written. */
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
/** Local storage: the tab the `lists` view kept before the choice was shared. Read to take it over. */
export const LISTS_TAB_KEY = "lists-tab";
