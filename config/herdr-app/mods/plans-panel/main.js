// Plans panel: what the repo of the shown space has planned. What is in progress, planned or blocked comes
// first, then the most recently updated ideas, each with when it was created and last updated and its open
// questions, and under them the plans finished last (views/plans-list.js).
//
// It follows the space and not the terminal in focus: another tab or another agent of the space changes
// nothing, since they work on the same plans.
//
// plan-conveyor's own plans.py says which plans there are (flows/plans.js), so that skill and a Python have
// to be there, and the panel says so when they are not. The toolbar hides this panel's button without the
// skill (`when.file` in the layout): a panel that is not on show does not run, so it cannot do that itself.
//
// Reading is paced by shared/polling.js: every twenty seconds, later while nothing changes, and not at all
// while the panel is hidden.

import { View } from "gpui-kit";
import { agents, checking, focused, notify, panes, spaces, theme, window } from "herdr";
import { shownPlace } from "./core/place.js";
import { startTarget } from "./core/start.js";
import { createPlansService } from "./flows/service.js";
import { startPlan } from "./flows/start.js";
import { createHost } from "./host.js";
import { isLostRead, nextPollDelay } from "./shared/polling.js";
import { plansList } from "./views/plans-list.js";

const CHECK_MS = 1500; // how often to look for another space, which is cheap
const PLANS_MS = 20_000; // plans change rarely, and listing them costs half a second
const PLANS_MAX_MS = 120_000; // and not at all while they stay as they are
const READING = "Listing plans…";

/** @typedef {import("gpui-kit").Context} Cx */
/** @typedef {import("./views/types.js").Plan} Plan */

export default class PlansPanel extends View {
  /**
   * @param {unknown} _props
   * @param {import("gpui-kit").AsyncContext} cx
   */
  init(_props, cx) {
    this.host = createHost();
    this.service = createPlansService(this.host);
    /** @type {import("./core/place.js").Place | null} */
    this.place = null; // the space the plans are for, and its folder
    /** @type {import("./views/types.js").Plans | null} */
    this.plans = null;
    this.message = "Open a space to see its plans."; // shown while there are no plans to show
    this.busy = false;
    this.busySince = 0;
    this.readId = 0; // which read is current: one that was given up, or was for another folder, must not answer
    this.last = 0;
    this.every = PLANS_MS;
    /** @type {Set<string>} */
    this.open = new Set(); // paths of the plans whose open questions are shown
    /** @type {string | null} */
    this.lastAgent = null; // the agent pane of this space selected last, which Start falls back to
    if (checking()) return;
    cx.timer.every(CHECK_MS, (cx) => this.tick(cx));
    this.tick(cx);
  }

  /** @param {Cx} cx */
  tick(cx) {
    if (window()?.visible === false) return;
    const place = shownPlace(spaces(), panes());
    if (place?.space !== this.place?.space) this.lastAgent = null; // a plan never goes to another space's agent
    const address = focused()?.terminal ?? null;
    if (agents().some((a) => a.address === address)) this.lastAgent = address;
    if (place?.folder !== this.place?.folder || place?.machine !== this.place?.machine) {
      this.plans = null;
      this.message = place ? READING : "Open a space to see its plans.";
      this.drop();
      cx.notify();
    }
    this.place = place;
    // A read the engine ended without an answer would leave `busy` set for good: give up on it and read again.
    if (this.busy && isLostRead(this.busySince, Date.now())) this.drop();
    if (!this.busy && Date.now() - this.last >= this.every) this.refresh(cx);
  }

  /** Forgets the read in flight, if any, so that the next look reads at once. */
  drop() {
    this.readId += 1;
    this.busy = false;
    this.last = 0;
    this.every = PLANS_MS;
  }

  /** @param {Cx} cx */
  refresh(cx) {
    const place = this.place;
    this.last = Date.now();
    if (!place) return;
    if (place.machine !== null) {
      this.message = "Spaces on another machine are not supported yet.";
      cx.notify();
      return;
    }
    this.busy = true;
    this.busySince = Date.now();
    const readId = ++this.readId;
    cx.spawn(async (cx) => {
      const { data, message } = await this.service.plans({ cwd: place.folder });
      if (readId !== this.readId) return;
      this.busy = false;
      const changed = JSON.stringify(data) !== JSON.stringify(this.plans ?? undefined);
      this.every = nextPollDelay(this.every, changed, PLANS_MS, PLANS_MAX_MS);
      this.plans = data ?? null;
      this.message = message ?? "";
      cx.notify();
    });
  }

  /**
   * @param {string} path
   * @param {Cx} cx
   */
  toggle(path, cx) {
    if (!this.open.delete(path)) this.open.add(path);
    cx.notify();
  }

  /**
   * @param {Plan} plan
   * @param {Cx} cx
   */
  start(plan, cx) {
    const agent = startTarget(agents(), focused(), this.lastAgent);
    cx.spawn(async () => notify(await startPlan(this.host, agent, plan)));
  }

  /** @param {Cx} _cx */
  render(_cx) {
    return plansList(this, theme());
  }
}
