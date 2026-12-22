// The view on show, read from the shared values. Every copy of the mod asks here, so they agree.

import { viewOf } from "../core/view.js";
import { SPACES_SORT_KEY, TAB_KEY, VIEW_KEY } from "./keys.js";

/** @import { View } from "../core/view.js" */
/** @import { Host } from "./host-type.js" */

/**
 * @param {Host} host
 * @param {View} setting where the list starts
 * @returns {View}
 */
export const currentView = (host, setting) =>
  viewOf({
    saved: host.shared(VIEW_KEY),
    tab: host.shared(TAB_KEY),
    spacesSort: host.shared(SPACES_SORT_KEY),
    setting,
  });
