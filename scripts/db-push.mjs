import { spawnSync } from "node:child_process"
import { createRequire } from "node:module"

const require = createRequire(import.meta.url)
const args = process.argv.slice(2)
const remote = args.includes("--remote")

// Opt in for this invocation only; keep Turbo's environment filtering enabled.
const result = spawnSync(
	process.execPath,
	[
		require.resolve("turbo/bin/turbo"),
		"--ui=tui",
		"-F",
		"@repo/db",
		"push",
		...args.filter(arg => arg !== "--remote"),
	],
	{
		stdio: "inherit",
		env: remote ? { ...process.env, ALLOW_REMOTE_PUSH: "1" } : process.env,
	}
)

if (result.error) console.error(result.error.message)
process.exit(result.status ?? 1)
