/**
 * T-008 plan §6.4 / §6.5 (M3): merge each customer's legacy DMs with super admins into one
 * "QLegal Tech Team" thread. THIS ROUND SHIPS THE DRY RUN ONLY (release gate, AC-18 / AC-22):
 * apply and rollback are refused until Ken's sign-off on a dry-run report is recorded.
 *
 * The dry run is read-only (one READ ONLY transaction) and never prints message content: per
 * customer it lists source threads, message and attachment counts, first/last timestamps, the
 * canonical thread (oldest), excluded threads with the reason, flags for Ken's spot check
 * (counts only), dedupe-key collisions (which would abort that customer on apply) and the
 * read-cursor plan; totals must reconcile (sum of sources = target).
 *
 * Usage (from apps/backend; local DB only):
 *   node --import tsx scripts/qchat-team-merge.mts --dry-run [--db <postgres-url>] [--out <dir>]
 */
import { mkdirSync, writeFileSync } from "node:fs"
import { join, resolve } from "node:path"
import pg, { type PoolClient } from "pg"

const { Pool, types } = pg
type Pool = InstanceType<typeof Pool>
// `timestamp` columns hold UTC wall time (Drizzle); read them as UTC, not the box's zone.
types.setTypeParser(1114, (value: string) => new Date(`${value.replace(" ", "T")}Z`))

const SYSTEM_USER_ID = "quanby-legal-system"
/** §6.5: staff↔staff threads stay direct (internal talk; the team alias would be wrong). */
const EXCLUDED_PEER_ROLES = new Set([
	"super_admin",
	"maxwell",
	"admin",
	"accounting",
	"sales",
	"warehouse",
])
/** §6.5: included but flagged for Ken (commercial negotiation). */
const COMMERCIAL_PEER_ROLES = new Set(["sub_org_admin"])
/** §6.5: keyword hits (counted, never printed). */
const SENSITIVE_PATTERN =
	"(password|passcode|\\motp\\M|\\mpin\\M|credential|bank|account (no|number)|card number|gcash|maya|\\mtin\\M|passport|driver'?s licen[cs]e|\\msss\\M|philhealth|pag-?ibig)"
/** Shipped automatic replies (plan §6.4 attribution backfill; detection rule to verify). */
const AUTOMATION_PREFIXES = [
	"Thank you for your question. Our team will review the details",
	"Hi! Welcome to QLegal",
]

type Args = { dryRun: boolean; apply: boolean; rollback: boolean; db: string; out: string }

function parseArgs(argv: string[]): Args {
	const get = (flag: string) => {
		const i = argv.indexOf(flag)
		return i >= 0 ? argv[i + 1] : undefined
	}
	return {
		dryRun: argv.includes("--dry-run"),
		apply: argv.includes("--apply"),
		rollback: argv.includes("--rollback"),
		db: get("--db") ?? "postgres://postgres:@localhost:5432/q-legal-new",
		out: resolve(get("--out") ?? "/tmp/qchat-team-merge"),
	}
}

function assertLocal(url: string) {
	const host = new URL(url).hostname
	if (!["localhost", "127.0.0.1", "[::1]"].includes(host)) {
		throw new Error(`Refusing non-local database host ${host} (local DB only)`)
	}
}

type ThreadRow = {
	id: string
	customer_id: string
	customer_role: string | null
	customer_deleted: boolean
	staff_id: string
	staff_role: string | null
	created_at: Date
	messages: string
	attachments: string
	first_at: Date | null
	last_at: Date | null
	customer_last_read_at: Date | null
	staff_last_read_at: Date | null
	sensitive_hits: string
	automation_detected: string
	enp_revoked: boolean
}

type CustomerReport = {
	customerUserId: string
	customerRole: string | null
	canonicalConversationId: string | null
	sources: {
		conversationId: string
		staffUserId: string
		messages: number
		attachments: number
		firstAt: string | null
		lastAt: string | null
	}[]
	excluded: { conversationId: string; staffUserId: string; reason: string; messages: number }[]
	flags: string[]
	sensitiveKeywordHits: number
	automationDetected: number
	unknownStaffMessagesStayHuman: number
	dedupeCollisions: number
	wouldAbort: boolean
	readCursors: { customerCursor: string | null; staffCursors: Record<string, string | null> }
	totals: {
		sourceMessages: number
		targetMessages: number
		sourceAttachments: number
		reconciles: boolean
	}
}

async function columnExists(client: PoolClient, table: string, column: string) {
	const { rows } = await client.query(
		`select 1 from information_schema.columns where table_name=$1 and column_name=$2`,
		[table, column]
	)
	return rows.length > 0
}

async function dryRun(pool: Pool, outDir: string) {
	const client = await pool.connect()
	try {
		await client.query("begin transaction read only")
		const hasM2 = await columnExists(client, "dm_conversations", "kind")
		const m2Filter = hasM2 ? `and c.kind = 'direct' and c.merged_into_conversation_id is null` : ""
		const { rows } = await client.query<ThreadRow>(
			`
			with pairs as (
				select c.*,
					case when lu.platform_role = 'super_admin' then c.high_user_id else c.low_user_id end as customer_id,
					case when lu.platform_role = 'super_admin' then c.low_user_id else c.high_user_id end as staff_id
				from dm_conversations c
				join users lu on lu.id = c.low_user_id
				join users hu on hu.id = c.high_user_id
				where (lu.platform_role = 'super_admin' or hu.platform_role = 'super_admin') ${m2Filter}
			)
			select p.id, p.customer_id, cu.platform_role as customer_role,
				(cu.deleted_at is not null) as customer_deleted,
				p.staff_id, su.platform_role as staff_role, p.created_at,
				count(m.id)::text as messages,
				count(m.id) filter (where m.file_url is not null)::text as attachments,
				min(m.created_at) as first_at, max(m.created_at) as last_at,
				case when p.low_user_id = p.customer_id then p.low_user_last_read_at else p.high_user_last_read_at end as customer_last_read_at,
				case when p.low_user_id = p.staff_id then p.low_user_last_read_at else p.high_user_last_read_at end as staff_last_read_at,
				count(m.id) filter (where m.content ~* $1)::text as sensitive_hits,
				count(m.id) filter (
					where m.sender_user_id = p.staff_id
					and (m.type = 'notification' or ${AUTOMATION_PREFIXES.map((_, i) => `m.content like $${i + 2} || '%'`).join(" or ")})
				)::text as automation_detected,
				exists (
					select 1 from enp_profiles e
					where e.user_id = p.customer_id and e.commission_certificate_status = 'revoked'
				) as enp_revoked
			from pairs p
			join users cu on cu.id = p.customer_id
			join users su on su.id = p.staff_id
			left join dm_messages m on m.conversation_id = p.id
			group by p.id, p.customer_id, cu.platform_role, cu.deleted_at, p.staff_id, su.platform_role,
				p.created_at, p.low_user_id, p.high_user_id, p.low_user_last_read_at, p.high_user_last_read_at
			order by p.customer_id, p.created_at, p.id
			`,
			[SENSITIVE_PATTERN, ...AUTOMATION_PREFIXES]
		)

		// Dedupe-key collisions: the same (sender, dedupe_key) in two source threads of one customer
		// would violate dm_messages_sender_dedupe_key_uidx after the re-point (abort that customer).
		const { rows: collisions } = await client.query<{ customer_id: string; n: string }>(
			`
			with pairs as (
				select c.id,
					case when lu.platform_role = 'super_admin' then c.high_user_id else c.low_user_id end as customer_id
				from dm_conversations c
				join users lu on lu.id = c.low_user_id
				join users hu on hu.id = c.high_user_id
				where (lu.platform_role = 'super_admin' or hu.platform_role = 'super_admin') ${m2Filter}
			)
			select customer_id, count(*)::text as n from (
				select p.customer_id, m.sender_user_id, m.dedupe_key
				from dm_messages m join pairs p on p.id = m.conversation_id
				where m.dedupe_key is not null
				group by p.customer_id, m.sender_user_id, m.dedupe_key
				having count(distinct m.conversation_id) > 1
			) x group by customer_id
			`
		)
		const collisionsByCustomer = new Map(collisions.map(r => [r.customer_id, Number(r.n)]))

		const byCustomer = new Map<string, ThreadRow[]>()
		for (const row of rows) {
			byCustomer.set(row.customer_id, [...(byCustomer.get(row.customer_id) ?? []), row])
		}

		const reports: CustomerReport[] = []
		const excludedOnly: CustomerReport[] = []
		for (const [customerId, threads] of byCustomer) {
			const first = threads[0]!
			const report: CustomerReport = {
				customerUserId: customerId,
				customerRole: first.customer_role,
				canonicalConversationId: null,
				sources: [],
				excluded: [],
				flags: [],
				sensitiveKeywordHits: 0,
				automationDetected: 0,
				unknownStaffMessagesStayHuman: 0,
				dedupeCollisions: collisionsByCustomer.get(customerId) ?? 0,
				wouldAbort: false,
				readCursors: { customerCursor: null, staffCursors: {} },
				totals: { sourceMessages: 0, targetMessages: 0, sourceAttachments: 0, reconciles: true },
			}
			for (const t of threads) {
				const reason =
					customerId === SYSTEM_USER_ID
						? "system_account"
						: EXCLUDED_PEER_ROLES.has(t.customer_role ?? "")
							? "staff_to_staff"
							: null
				if (reason) {
					report.excluded.push({
						conversationId: t.id,
						staffUserId: t.staff_id,
						reason,
						messages: Number(t.messages),
					})
					continue
				}
				report.sources.push({
					conversationId: t.id,
					staffUserId: t.staff_id,
					messages: Number(t.messages),
					attachments: Number(t.attachments),
					firstAt: t.first_at?.toISOString() ?? null,
					lastAt: t.last_at?.toISOString() ?? null,
				})
				report.sensitiveKeywordHits += Number(t.sensitive_hits)
				report.automationDetected += Number(t.automation_detected)
				report.readCursors.staffCursors[t.staff_id] = t.staff_last_read_at?.toISOString() ?? null
				const cursor = t.customer_last_read_at
				const current = report.readCursors.customerCursor
				// Never mark unread read: the customer's cursor is the MIN of their source cursors.
				if (cursor === null) report.readCursors.customerCursor = current ?? null
				if (cursor && (!current || cursor.toISOString() < current)) {
					report.readCursors.customerCursor = cursor.toISOString()
				}
				if (t.enp_revoked && !report.flags.includes("enp_discipline"))
					report.flags.push("enp_discipline")
			}
			if (report.sources.length === 0) {
				excludedOnly.push(report)
				continue
			}
			report.canonicalConversationId = report.sources[0]!.conversationId
			if (report.sensitiveKeywordHits > 0) report.flags.push("sensitive_keywords")
			if (COMMERCIAL_PEER_ROLES.has(report.customerRole ?? "")) report.flags.push("commercial")
			if (first.customer_deleted) report.flags.push("deleted_read_only")
			if (report.sources.length > 1) report.flags.push("multi_thread_merge")
			report.totals.sourceMessages = report.sources.reduce((n, s) => n + s.messages, 0)
			report.totals.sourceAttachments = report.sources.reduce((n, s) => n + s.attachments, 0)
			report.wouldAbort = report.dedupeCollisions > 0
			reports.push(report)
		}

		// Reconciliation: re-pointing keeps every row, so the target count is one query over all
		// sources and must equal the per-thread sum.
		for (const report of reports) {
			const { rows: target } = await client.query<{ n: string }>(
				`select count(*)::text as n from dm_messages where conversation_id = any($1)`,
				[report.sources.map(s => s.conversationId)]
			)
			report.totals.targetMessages = Number(target[0]?.n ?? 0)
			report.totals.reconciles = report.totals.targetMessages === report.totals.sourceMessages
		}
		await client.query("rollback")

		const summary = {
			generatedAt: new Date().toISOString(),
			mode: "dry-run",
			m2Present: hasM2,
			customers: reports.length,
			sourceThreads: reports.reduce((n, r) => n + r.sources.length, 0),
			multiThreadCustomers: reports.filter(r => r.sources.length > 1).length,
			excludedThreads: [...reports, ...excludedOnly].reduce((n, r) => n + r.excluded.length, 0),
			excludedByReason: countBy(
				[...reports, ...excludedOnly].flatMap(r => r.excluded.map(e => e.reason))
			),
			flaggedCustomers: countBy(reports.flatMap(r => r.flags)),
			sourceMessages: reports.reduce((n, r) => n + r.totals.sourceMessages, 0),
			targetMessages: reports.reduce((n, r) => n + r.totals.targetMessages, 0),
			sourceAttachments: reports.reduce((n, r) => n + r.totals.sourceAttachments, 0),
			automationDetected: reports.reduce((n, r) => n + r.automationDetected, 0),
			customersWithDedupeCollisions: reports.filter(r => r.wouldAbort).length,
			allReconcile: reports.every(r => r.totals.reconciles),
		}
		mkdirSync(outDir, { recursive: true })
		writeFileSync(
			join(outDir, "dry-run.json"),
			JSON.stringify({ summary, customers: reports, excludedOnly }, null, 2)
		)
		writeFileSync(join(outDir, "dry-run.md"), renderMarkdown(summary, reports, excludedOnly))
		console.log(JSON.stringify(summary, null, 2))
		console.log(`Report: ${join(outDir, "dry-run.md")}`)
		return summary
	} catch (error) {
		await client.query("rollback").catch(() => undefined)
		throw error
	} finally {
		client.release()
	}
}

function countBy(values: string[]): Record<string, number> {
	const out: Record<string, number> = {}
	for (const v of values) out[v] = (out[v] ?? 0) + 1
	return out
}

function renderMarkdown(
	summary: Record<string, unknown>,
	reports: CustomerReport[],
	excludedOnly: CustomerReport[]
): string {
	const lines = [
		"# QChat team merge — DRY RUN (T-008 M3)",
		"",
		"No data was changed. Message content is never printed; sensitive matches are counts only.",
		"Apply is blocked until Ken signs off on this report (AC-22).",
		"",
		"## Summary",
		"",
		...Object.entries(summary).map(
			([k, v]) => `- **${k}**: ${typeof v === "object" ? JSON.stringify(v) : v}`
		),
		"",
		"## Customers",
		"",
		"| Customer | Role | Canonical | Sources | Messages (src → target) | Attachments | First → last | Flags | Excluded | Abort |",
		"|---|---|---|---|---|---|---|---|---|---|",
		...reports.map(r => {
			const firsts = r.sources
				.map(s => s.firstAt)
				.filter(Boolean)
				.sort()
			const lasts = r.sources
				.map(s => s.lastAt)
				.filter(Boolean)
				.sort()
			return `| ${r.customerUserId} | ${r.customerRole ?? "?"} | ${r.canonicalConversationId} | ${r.sources.length} | ${r.totals.sourceMessages} → ${r.totals.targetMessages}${r.totals.reconciles ? "" : " ✗"} | ${r.totals.sourceAttachments} | ${firsts[0] ?? "—"} → ${lasts.at(-1) ?? "—"} | ${r.flags.join(", ") || "—"} | ${r.excluded.map(e => `${e.conversationId} (${e.reason})`).join(", ") || "—"} | ${r.wouldAbort ? "yes (dedupe collision)" : "no"} |`
		}),
		"",
		"## Excluded (stay direct)",
		"",
		...[...reports, ...excludedOnly].flatMap(r =>
			r.excluded.map(
				e =>
					`- ${e.conversationId}: ${r.customerUserId} ↔ ${e.staffUserId} — ${e.reason} (${e.messages} messages)`
			)
		),
		"",
	]
	return lines.join("\n")
}

async function main() {
	const args = parseArgs(process.argv.slice(2))
	if (args.apply || args.rollback) {
		console.error(
			"Refusing: M3 apply/rollback are not part of this release step. Run --dry-run and record Ken's sign-off first (T-008 AC-22)."
		)
		process.exit(2)
	}
	if (!args.dryRun) {
		console.error("Pass --dry-run (the only mode available).")
		process.exit(2)
	}
	assertLocal(args.db)
	const pool = new Pool({ connectionString: args.db, max: 1 })
	try {
		const summary = await dryRun(pool, args.out)
		if (!summary.allReconcile) process.exitCode = 1
	} finally {
		await pool.end()
	}
}

void main().catch(error => {
	console.error(error instanceof Error ? error.message : error)
	process.exit(1)
})
