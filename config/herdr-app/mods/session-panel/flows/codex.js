// OpenAI Codex's sessions. How the one of a terminal is found is in shared/codex-sessions.js.

import { readCodex } from "../core/readers/codex.js";
import { firstLine, PROMPT_CHARS } from "../core/records.js";
import { eventReport, feedAgentEvents, feedEvents } from "../core/session-events.js";
import { newAgent } from "../core/subagents.js";
import { readAppended, TranscriptRewritten } from "../shared/append-reader.js";
import { codexFile, findCodexSession, threadOf } from "../shared/codex-sessions.js";
import { DataError, HostError } from "../shared/errors.js";
import { remembered } from "../shared/remembered.js";
import { eventCalls, eventFacts } from "./event-program.js";
import { dueForRead } from "./transcripts.js";

/** @import { Program } from "./programs.js" */
/** @import { AgentFiles } from "./transcripts.js" */

/** How long which session a folder has is believed. */
export const FOUND_MS = 15_000;
/** @type {AgentFiles} */
const agents = {
  async list(host, store, state) {
    /** @type {{ name: string, path: string }[]} */
    const files = [];
    for (const id of Object.keys(state?.agents ?? {})) {
      const path = await codexFile(host, store, id);
      if (path !== undefined) files.push({ name: id, path });
    }
    return files;
  },
  async read(host, store, state, _transcript, poll) {
    let grew = false;
    for (const { name, path } of await agents.list(host, store, state, "")) {
      const agent = state.agents[name];
      if (agent === undefined || !dueForRead(agent, agent.running, poll)) continue;
      const { offset, running } = agent;
      try {
        await readAppended(host, path, agent, (lines, placed) =>
          feedAgentEvents(readCodex, state, agent, lines, placed),
        );
      } catch (error) {
        const { call, type } = agent;
        if (error instanceof TranscriptRewritten) state.agents[name] = { ...newAgent(), call, type };
        else if (!(error instanceof HostError || error instanceof DataError)) throw error;
      }
      agent.quiet = agent.offset === offset ? agent.quiet + 1 : 0;
      grew ||= agent.offset !== offset || agent.running !== running;
    }
    return grew;
  },
  whose: async (_host, _file, agent) => ({ call: agent?.call ?? null, running: agent?.running ?? false }),
  report: () => eventReport(readCodex),
};

/** @type {Program} */
export const codex = {
  name: "Codex",
  find: (host, store, { folder, title }) =>
    remembered(store, host.now(), `codex:${folder ?? ""}:${title ?? ""}`, FOUND_MS, async () => {
      const found = await findCodexSession(host, store, { folder, title });
      return found && { transcript: found.path, title: found.name && firstLine(found.name, PROMPT_CHARS) };
    }),
  locate: codexFile,
  reader: {
    prefix: "codex-",
    id: threadOf,
    feed: (state, lines, placed) => feedEvents(readCodex, state, lines, placed),
    agents,
  },
  calls: () => eventCalls(readCodex),
  facts: (host, store, state) => eventFacts(host, store, state, true),
};
