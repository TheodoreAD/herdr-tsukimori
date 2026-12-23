// The pure functions of the plans panel's core, under the names the golden files call them by. A golden
// argument is plain JSON, so a function that answers with a Map answers with an object here.
//
// Nothing in this file imports from Node: the QuickJS runner loads it too.

import {
  clockTime,
  commitTimes,
  createdAt,
  finishedPlans,
  heading,
  openQuestions,
  planGroup,
  planRows,
  questionStarts,
  retiredPlan,
  updatedAt,
} from "../../../config/herdr-app/mods/plans-panel/core/plans.js";
import { lengthOf } from "../../../config/herdr-app/mods/plans-panel/shared/text.js";

/** @import { FunctionTable } from "../golden-runner.js" */

/** @type {FunctionTable} */
export const coreFunctions = {
  heading,
  planGroup,
  // The Python counted characters; the offsets here are in UTF-16 units, which only the core uses.
  questionStarts: (/** @type {string} */ text) => questionStarts(text).map((at) => lengthOf(text.slice(0, at))),
  openQuestions,
  commitTimes: (/** @type {string} */ log) => Object.fromEntries(commitTimes(log)),
  clockTime,
  createdAt,
  updatedAt,
  planRows,
  finishedPlans,
  retiredPlan,
};
