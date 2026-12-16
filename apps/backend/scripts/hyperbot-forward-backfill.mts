/**
 * Hyper Bot backfill: re-sends decided HyperVerge KYC results that never reached Hyper Bot,
 * through the durable outbox, marked "source": "backfill" and "historical": true so Hyper Bot
 * logs them quietly (no re-review, no alerts).
 *
 * Dry run by default: lists the exact transaction ids, statuses and what would happen. Nothing
 * is written until --apply, and --apply needs --confirm-db=<Supabase project ref> matching the
 * DATABASE_URL in use. Idempotent: one outbox row per (transaction, decision), and anything
 * already forwarded (outbox "sent" or a pre-outbox claim) is skipped.
 *
 * Usage (from apps/backend; times are ISO, so give the zone):
 *   node --import tsx scripts/hyperbot-forward-backfill.mts --from 2026-12-15T00:53:00+08:00 --to 2026-12-16T04:57:00+08:00
 *   ... same window ... --apply --confirm-db=<ref>              # queue; the backend worker sends them
 *   ... same window ... --apply --confirm-db=<ref> --send-now   # queue and send from this process
 *   --by decided|created   window column (default decided = webhook or SDK callback time)
 *   --include-cancelled    also list user_cancelled attempts (sent as applicationStatus user_cancelled)
 *
 * Synthetic test sends (transaction ids must start with "test-"; no local record is read or made):
 *   ... --synthetic test-abc:needs_review,test-def:user_cancelled --apply --confirm-db=<ref> --send-now --no-retry
 *
 * --forward-env <file>: read HYPERBOT_FORWARD_URL / HYPERBOT_WEBHOOK_SECRET from this file instead
 * of the app env (one-off target; values are never printed).
 * Optional: ENV_FILE=/path/to/.env (default: apps/backend/.env)
 */
import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { config, parse } from "dotenv"

const __dirname = fileURLToPath(new URL(".", import.meta.url))
config({ path: process.env.ENV_FILE?.trim() || resolve(__dirname, "../.env") })

type Args = Record<string, string | true>
function parseArgs(argv: string[]): Args {
	const out: Args = {}
	for (let i = 0; i < argv.length; i++) {
		const arg = argv[i]!
		if (!arg.startsWith("--")) continue
		const eq = arg.indexOf("=")
		if (eq > 0) out[arg.slice(2, eq)] = arg.slice(eq + 1)
		else if (argv[i + 1] && !argv[i + 1]!.startsWith("--")) out[arg.slice(2)] = argv[++i]!
		else out[arg.slice(2)] = true
	}
	return out
}

const args = parseArgs(process.argv.slice(2))
const apply = args.apply === true
const sendNow = args["send-now"] === true
const noRetry = args["no-retry"] === true

function projectRef(url: string): string | null {
	return (
		url.match(/postgres\.([a-z0-9]+)[:@]/)?.[1] ??
		url.match(/db\.([a-z0-9]+)\.supabase\.co/)?.[1] ??
		null
	)
}

const pht = (date: Date | null) =>
	date
		? new Intl.DateTimeFormat("en-PH", {
				timeZone: "Asia/Manila",
				dateStyle: "medium",
				timeStyle: "medium",
			}).format(date) + " PHT"
		: "-"

async function main(): Promise<void> {
	const databaseUrl = process.env.DATABASE_URL?.trim()
	if (!databaseUrl) throw new Error("DATABASE_URL is required")
	const ref = projectRef(databaseUrl)
	console.log(`Database project ref: ${ref ?? "unknown"}`)
	console.log(
		`Mode: ${apply ? (sendNow ? "APPLY + SEND NOW" : "APPLY (queue for the backend worker)") : "DRY RUN"}`
	)
	if (apply && (!ref || args["confirm-db"] !== ref)) {
		throw new Error(
			`--apply needs --confirm-db=<project ref of DATABASE_URL> (this database is ${ref ?? "unknown"})`
		)
	}

	let settings: { url?: string; secret?: string } = {}
	if (typeof args["forward-env"] === "string") {
		const parsed = parse(readFileSync(args["forward-env"], "utf8"))
		settings = {
			url: parsed.HYPERBOT_FORWARD_URL ?? "",
			secret: parsed.HYPERBOT_WEBHOOK_SECRET ?? "",
		}
		console.log(`Forward target: from --forward-env file (host ${safeHost(settings.url)})`)
	} else {
		console.log(`Forward target: app env (host ${safeHost(process.env.HYPERBOT_FORWARD_URL)})`)
	}

	const outbox = await import("../src/modules/v1/onboarding/hyperbot-forward-outbox")
	const sweep = await import("../src/modules/v1/onboarding/hyperbot-forward-sweep")
	const { db, dbPool } = await import("../src/common/database/database.client")
	const { sql } = await import("drizzle-orm")

	type Plan = {
		transactionId: string
		applicationStatus: string
		decision: string | null
		action: "enqueue" | "skip"
		reason?: string
		line: string
	}
	const plans: Plan[] = []

	if (typeof args.synthetic === "string") {
		for (const pair of args.synthetic.split(",")) {
			const [transactionId, applicationStatus] = pair.split(":").map(s => s?.trim() ?? "")
			if (!transactionId?.startsWith("test-"))
				throw new Error(`Synthetic ids must start with "test-": ${transactionId}`)
			if (!applicationStatus) throw new Error(`Missing status for ${transactionId}`)
			plans.push({
				transactionId,
				applicationStatus,
				decision: null,
				action: "enqueue",
				line: `${transactionId}  synthetic  applicationStatus=${applicationStatus}`,
			})
		}
	} else {
		if (typeof args.from !== "string" || typeof args.to !== "string")
			throw new Error("--from and --to are required")
		const from = new Date(args.from)
		const to = new Date(args.to)
		if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime()) || from >= to)
			throw new Error("Bad --from/--to")
		const column = args.by === "created" ? "created" : "decided"
		console.log(`Window (${column}): ${pht(from)} to ${pht(to)}`)
		const rows = await sweep.loadHyperbotCandidates({ column, from, to, limit: 5000 })
		for (const row of rows) {
			const plan = sweep.planHyperbotCandidate(row, { mode: "backfill" })
			const cancelled = plan.decision === "user_cancelled"
			const action = cancelled && args["include-cancelled"] !== true ? "skip" : plan.action
			const reason =
				cancelled && args["include-cancelled"] !== true && plan.action === "enqueue"
					? "cancelled_not_included"
					: plan.reason
			plans.push({
				transactionId: plan.transactionId,
				applicationStatus: plan.applicationStatus ?? "",
				decision: plan.decision,
				action,
				reason,
				line: [
					plan.transactionId,
					`db=${plan.dbStatus}`,
					`hv=${plan.applicationStatus ?? "-"}`,
					`decision=${plan.decision ?? "-"}`,
					`via=${plan.via ?? "-"}`,
					`decidedAt=${pht(plan.decidedAt)}`,
				].join("  "),
			})
		}
	}

	const toSend = plans.filter(p => p.action === "enqueue")
	console.log(`\nWould send (${toSend.length}):`)
	for (const p of toSend) console.log(`  SEND  ${p.line}`)
	const skipped = plans.filter(p => p.action === "skip")
	console.log(`\nSkipped (${skipped.length}):`)
	for (const p of skipped) console.log(`  SKIP  ${p.line}  reason=${p.reason}`)
	const byDecision = new Map<string, number>()
	for (const p of toSend)
		byDecision.set(p.applicationStatus, (byDecision.get(p.applicationStatus) ?? 0) + 1)
	console.log(
		`\nTo send by applicationStatus: ${[...byDecision].map(([k, v]) => `${k}=${v}`).join(", ") || "none"}`
	)

	if (!apply) {
		console.log("\nDry run only. Nothing was written or sent.")
		await dbPool.end()
		return
	}

	const synthetic = typeof args.synthetic === "string"
	const ids: string[] = []
	for (const p of toSend) {
		const outcome = await outbox.enqueueHyperbotForward(
			{
				webhook: {
					transactionId: p.transactionId,
					applicationStatus: p.applicationStatus,
					status: p.applicationStatus,
				},
				applicationStatus: p.applicationStatus,
				origin: synthetic ? "test" : "backfill",
				source: "backfill",
				// With --send-now, hide the rows from the backend worker so only this process sends them.
				holdMs: sendNow ? 10 * 60_000 : 0,
				noKick: true,
			},
			{ settings, ...(synthetic ? { loadContext: async () => null } : {}) }
		)
		console.log(
			`  queue ${p.transactionId}: ${outcome.action}${outcome.reason ? ` (${outcome.reason})` : ""}`
		)
		if (outcome.id) ids.push(outcome.id)
	}

	if (sendNow && ids.length > 0) {
		const summary = await outbox.processDueHyperbotForwards({
			ids,
			noRetry,
			settings,
			limit: ids.length,
		})
		console.log(`\nSend: ${JSON.stringify(summary)}`)
	}
	if (ids.length > 0) {
		const result = await db.execute(sql`
			SELECT hv_transaction_id, application_status, state, attempts, last_http_status, last_latency_ms,
				sent_at AT TIME ZONE 'UTC' AS sent_at
			FROM hyperbot_kyc_forward_outbox WHERE id IN (${sql.join(
				ids.map(id => sql`${id}`),
				sql`, `
			)})
			ORDER BY created_at
		`)
		console.log("\nOutbox rows:")
		for (const row of (result as unknown as { rows: Record<string, unknown>[] }).rows) {
			const sentAt = row.sent_at ? new Date(String(row.sent_at)) : null
			console.log(
				`  ${row.hv_transaction_id}  ${row.application_status}  state=${row.state}  attempts=${row.attempts}  http=${row.last_http_status ?? "-"}  latencyMs=${row.last_latency_ms ?? "-"}  sentAt=${pht(sentAt)}`
			)
		}
	}
	await dbPool.end()
}

function safeHost(url: string | undefined): string {
	try {
		return url ? new URL(url).host : "unset"
	} catch {
		return "invalid"
	}
}

main().catch(error => {
	console.error(error instanceof Error ? error.message : String(error))
	process.exit(1)
})
