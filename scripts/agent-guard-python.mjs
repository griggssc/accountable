// The coding agent's PreToolUse hook: stops a shell command that runs Python without uv. See .claude/settings.json.

import { readFileSync } from "node:fs";

import { pythonGuardReply } from "./agent-hooks.mjs";

const reply = pythonGuardReply(JSON.parse(readFileSync(0, "utf8")));
if (reply) console.log(JSON.stringify(reply));
