// The moonlit clearing: the agents as spirits in a landscape that takes the place of the sidebar and the
// terminals, and a festival of all the creatures. What stands where is in core/ (pure), what it asks of
// Herdr goes through flows/ and host.js, views/ only draw, and the pictures come from tasks/clearing_*.py.
// The layout holds the mod twice: the scene, hidden until it is asked for, and with `"gate": true` in its
// props the block that hears its commands meanwhile.

import { View } from "gpui-kit";
import { createHost } from "./host.js";
import { GateView } from "./views/gate.js";
import { SceneView } from "./views/scene.js";

export default class Clearing extends View {
  /**
   * @param {unknown} props
   * @param {import("gpui-kit").AsyncContext} cx
   */
  init(props, cx) {
    const host = createHost();
    this.inner = host.props().gate === true ? new GateView(host) : new SceneView(host);
    this.inner.init(props, cx);
  }

  render() {
    return this.inner?.render() ?? "";
  }
}
