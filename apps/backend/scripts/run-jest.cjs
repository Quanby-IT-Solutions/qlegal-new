// Windows can fail to fork Jest workers with spawn UNKNOWN when system memory
// is tight. Run in this process by default; explicit worker flags remain usable.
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

if (process.platform === "win32" && !hasWorkerOption) args.unshift("--runInBand")

require("jest").run(args)
