// Opening the decision page, and knowing whether there is one. The page itself is never asked: the system says what
// listens on this computer, and its browser shows the page.

import { addressOf, looking, PAGE, showing } from "../core/decide.js";

/** @import { Page } from "../core/decide.js" */
/** @import { Host } from "./host-type.js" */

/** How long an opening is waited for: a second press meanwhile opens no second window. */
export const OPENING_MS = 5_000;

/** @param {Host} host @param {Page} [page] */
export function createDecide(host, page = PAGE) {
  let openedAt = Number.NEGATIVE_INFINITY;
  let there = false;

  /** @param {string} title @param {string} body */
  const say = (title, body) => host.notify({ title, body, level: "warning" });

  function notThere() {
    there = false;
    openedAt = Number.NEGATIVE_INFINITY;
    say("The decision page is not open", `Nothing listens at 127.0.0.1:${page.port}. An agent starts it when it asks.`);
  }

  /** Whether the page is there. Where the system cannot say, it is taken to be: the browser will tell. */
  async function look() {
    const line = looking(host.platform, page);
    if (line === null) return true;
    const { failure, out } = await host.exec(line.command, line.args);
    return failure !== null || out !== "";
  }

  return {
    /** Whether the page was there at the last look. */
    isThere: () => there,

    /** Looks again. It starts a program, so the scene does it when it opens and no oftener. */
    async look() {
      there = await look();
    },

    /** Brings the page in front of the person, or says why not. */
    async open() {
      if (host.now() - openedAt < OPENING_MS) return;
      openedAt = host.now();
      const { command, args } = showing(host.platform, page);
      // On Windows the script that opens it looks first. Elsewhere the opener would show the browser's own error.
      const windows = command === "powershell.exe";
      if (!windows && !(await look())) return notThere();
      const { failure, out } = await host.exec(command, args);
      if (windows && out === "none") return notThere();
      there = true;
      if (failure === null) return;
      openedAt = Number.NEGATIVE_INFINITY;
      host.warn(`decide: ${command}: ${failure}`);
      say("The decision page could not be shown", `Open it in your browser: ${addressOf(page)}`);
    },
  };
}
