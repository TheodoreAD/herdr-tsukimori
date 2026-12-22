// Every case table of the sidebar's core, by name, for the Node and the QuickJS runs alike.
import { cases as agents } from "./cases/agents.js";
import { cases as checkouts } from "./cases/checkouts.js";
import { cases as machines } from "./cases/machines.js";
import { cases as misc } from "./cases/misc.js";
import { cases as moving } from "./cases/moving.js";
import { cases as paneLine } from "./cases/pane-line.js";
import { cases as pullRequests } from "./cases/pull-requests.js";
import { cases as projects } from "./cases/projects.js";
import { cases as settings } from "./cases/settings.js";
import { cases as spaces } from "./cases/spaces.js";
import { cases as view } from "./cases/view.js";
import { cases as questions } from "./cases/questions.js";

export const TABLES = { settings, "pull-requests": pullRequests, checkouts, spaces, projects, moving, machines, agents, questions, "pane-line": paneLine, view, misc };
