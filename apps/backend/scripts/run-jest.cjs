// Run Jest with memory that stays bounded on every OS.
//
// Root cause of the Windows OOM (exit 134): Windows used to default to --runInBand, so all
// ~730 suites (ts-jest, Nest testing modules, pdf/crypto fixtures) loaded into one process
// whose heap only grows; it hit the V8 limit about 16 minutes in. Jest can only recycle
// memory by restarting workers, so on Windows run two workers (forking many at once can fail
// with spawn UNKNOWN when system memory is tight) and, everywhere, restart a worker once it
// holds more than JEST_WORKER_IDLE_MEMORY_LIMIT (default 1536MB) after a test file.
// Explicit --runInBand / --maxWorkers / --workerIdleMemoryLimit flags still win.
const args = process.argv.slice(2)
const hasWorkerOption = args.some(
	arg =>
		arg === "--runInBand" ||
		arg === "-i" ||
		arg === "--maxWorkers" ||
		arg.startsWith("--maxWorkers=") ||
		arg === "-w" ||
		/^-w\d/.test(arg)
)
const hasIdleLimit = args.some(arg => arg.startsWith("--workerIdleMemoryLimit"))
const watching = args.some(arg => arg === "--watch" || arg === "--watchAll")

if (process.platform === "win32" && !hasWorkerOption) args.unshift("--maxWorkers=2")
if (!hasIdleLimit && !watching) {
	args.unshift(`--workerIdleMemoryLimit=${process.env.JEST_WORKER_IDLE_MEMORY_LIMIT || "1536MB"}`)
}

require("jest").run(args)