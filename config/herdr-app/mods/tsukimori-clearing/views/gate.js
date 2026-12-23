// The clearing's ear: a block with nothing in it. The scene is hidden until it is asked for, and Herdr gives a
// mod's commands only to a block that shows, so without this one neither the moon over the forest nor the
// command palette could open it. The layout gives it no width.

import { div } from "gpui-kit";
import { listen } from "../flows/commands.js";

/** @import { Host } from "../flows/host-type.js" */

export class GateView {
  /** @param {Host} host */
  constructor(host) {
    this.host = host;
  }

  /**
   * @param {unknown} _props
   * @param {import("gpui-kit").AsyncContext} cx
   */
  init(_props, cx) {
    if (this.host.checking()) return;
    cx.spawn((cx) => listen(this.host, () => cx.notify()));
  }

  render() {
    return div().id("clearing-gate");
  }
}
