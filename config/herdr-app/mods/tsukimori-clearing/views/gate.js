// The moon in the top bar that opens the clearing and closes it. It is always in the layout, so it is also
// what hears the mod's commands: Herdr delivers none to a block that is hidden.

import { div, svg } from "gpui-kit";
import { listen } from "../flows/commands.js";
import { isShown, toggle } from "../flows/toggle.js";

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
    const { host } = this;
    const colours = host.theme();
    const on = isShown(host);
    const button = div()
      .id("clearing-gate")
      .size(26)
      .flex_none()
      .flex()
      .items_center()
      .justify_center()
      .rounded(6)
      .cursor_pointer()
      .text_color(/** @type {`#${string}`} */ (on ? colours.accent : colours.dim))
      .tooltip(on ? "Back to work" : "The moonlit clearing")
      .accessibility_label("The moonlit clearing")
      .hover((s) =>
        s.bg(/** @type {`#${string}`} */ (colours.hover)).text_color(/** @type {`#${string}`} */ (colours.foreground)),
      )
      .on_mouse_down("left", (_event, cx) => cx.stop_propagation())
      .on_click((_event, cx) => {
        toggle(host);
        cx.notify();
      })
      .child(svg("mods/tsukimori-clearing/icons/moon.svg").size(14).flex_none());
    return div().size_full().flex().items_center().justify_center().child(button);
  }
}
