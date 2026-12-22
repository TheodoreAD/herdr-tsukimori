// Starting a plan in an agent: which agent, whether it can take it now, and the line it is sent.

/** @typedef {{ address: string, status: string, title: string | null, app: string | null }} Agent */

const LOCAL_TERMINAL = /^t[0-9a-z]+$/u;

/**
 * The agent Start types into: the focused one, else the agent pane selected last, else the one an agent
 * block shows. Selecting a shell or the panel itself therefore doesn't lose the target.
 * @template {{ address: string }} A
 * @param {readonly A[]} agents
 * @param {{ terminal: string | null, agent: string | null } | null} focus
 * @param {string | null} last
 * @returns {A | null}
 */
export function startTarget(agents, focus, last) {
  for (const address of [focus?.terminal, last, focus?.agent]) {
    const agent = agents.find((one) => one.address === address);
    if (agent !== undefined) return agent;
  }
  return null;
}

/**
 * Why a plan cannot be sent to this agent now, or null when it can. An agent that is working is never typed
 * into. That is checked here rather than with `hc send --if idle`, because hc keeps calling a finished agent
 * "done" after it has been looked at, and so refuses it. hc itself refuses a blocked agent and waits for a
 * draft the person has not finished.
 * @param {Agent | null} agent
 * @returns {string | null}
 */
export function whyNotNow(agent) {
  if (agent === null || !LOCAL_TERMINAL.test(agent.address)) return "Select an agent pane on this computer first.";
  if (agent.status !== "working" && agent.status !== "blocked") return null;
  return `That agent is ${agent.status}. Press Start when it has finished.`;
}

/**
 * One line, which points the agent at the plan-conveyor skill's `clarify` guide. The procedure for asking
 * the open questions lives in the skill, so any agent on any machine gets the same interview.
 * @param {string} path
 * @returns {string}
 */
export function startLine(path) {
  return (
    `Start the plan ${path}. Run \`python3 ~/.agents/skills/plan-conveyor/scripts/plans.py guide clarify\` ` +
    "and follow it: ask me the plan's open questions one at a time."
  );
}

/**
 * Why an `hc` command failed, in words: piped, hc prints its errors as `{"error": {...}}`.
 * @param {{ code: number, stdout: string, stderr: string }} done
 * @returns {string}
 */
export function hcFailure(done) {
  const line = done.stderr.trim().split("\n").pop() || done.stdout.trim().split("\n").pop() || "";
  try {
    return String(JSON.parse(line).error.message);
  } catch (_error) {
    return line || `exit code ${done.code}`; // not JSON, or not an error in hc's shape: its own words
  }
}
