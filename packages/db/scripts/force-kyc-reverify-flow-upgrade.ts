/**
 * One-off: require every verified ENP and client who is not yet enrolled in HyperVerge face dedupe
 * to complete KYC again, so their next verification enrolls them in the new face-auth flow.
 *
 * Targets `enp_profiles` / `client_profiles` rows with `identity_status = 'verified'` and no dedupe
 * enrolment. Each is set to `unverified` with `identity_last_expired_at = now` and
 * `identity_reverify_reason = 'flow_upgrade'`, which shows the "new verification flow" renewal copy.
 * No other account data is touched.
 *
 * Dry run by default (counts + sample emails). Writing requires all of:
 *   --apply
 *   --expect-project <supabase project ref>   (must match the connected DATABASE_URL)
 *   CONFIRM_FORCE_KYC_REVERIFY=yes
 *
 * Usage (from repo root), passing the target URL inline instead of editing .env:
 *   DATABASE_URL="<url>" pnpm -F @repo/db db:force-kyc-reverify -- --expect-project <ref>
 *   DATABASE_URL="<url>" CONFIRM_FORCE_KYC_REVERIFY=yes \
 *     pnpm -F @repo/db db:force-kyc-reverify -- --expect-project <ref> --apply
 */
import { randomUUID } from "node:crypto"
import { dirname, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { config } from "dotenv"
import { and, eq, isNull, or } from "drizzle-orm"

import { createDBClient, getDBPool } from "../src/client.js"
import { auditEvents, clientProfiles, enpProfiles, users } from "../src/schema.js"

const scriptDir = dirname(fileURLToPath(import.meta.url))
config({ path: resolve(scriptDir, "../../../apps/backend/.env") })
config()

const REASON = "flow_upgrade" as const
const EVENT_TYPE = "identity_reverify_flow_upgrade"
const SAMPLE_SIZE = 10

type Args = { apply: boolean; expectProject: string | null }

function parseArgs(argv: string[]): Args {
	const args = argv.filter(arg => arg !== "--")
	const expectIdx = args.indexOf("--expect-project")
	const expectProject = expectIdx >= 0 ? (args[expectIdx + 1]?.trim() ?? "") : null
	return { apply: args.includes("--apply"), expectProject: expectProject || null }
}

/** Supabase project ref from a pooler user (`postgres.<ref>`) or direct host (`db.<ref>.supabase.co`). */
export function supabaseProjectRef(connectionString: string): string | null {
	let url: URL
	try {
		url = new URL(connectionString)
	} catch {
		return null
	}
	const user = decodeURIComponent(url.username)
	const fromUser = /^postgres\.([a-z0-9]+)$/i.exec(user)?.[1]
	if (fromUser) return fromUser
	return /^db\.([a-z0-9]+)\.supabase\.co$/i.exec(url.hostname)?.[1] ?? null
}

const enpTargets = and(
	eq(enpProfiles.identityStatus, "verified"),
	or(isNull(enpProfiles.hypervergeDedupeEnrolledAt), isNull(enpProfiles.hypervergeDedupeUid))
)
const clientTargets = and(
	eq(clientProfiles.identityStatus, "verified"),
	or(isNull(clientProfiles.hypervergeDedupeEnrolledAt), isNull(clientProfiles.hypervergeDedupeUid))
)

async function main(): Promise<void> {
	const { apply, expectProject } = parseArgs(process.argv.slice(2))
	const connectionString = process.env.DATABASE_URL?.trim()
	if (!connectionString) {
		console.error("DATABASE_URL is not set.")
		process.exit(1)
	}

	const host = new URL(connectionString).hostname
	const projectRef = supabaseProjectRef(connectionString)
	console.log(`Database host:   ${host}`)
	console.log(`Supabase project: ${projectRef ?? "(not a Supabase URL)"}`)
	console.log(`Mode:            ${apply ? "APPLY" : "dry run"}`)
	console.log("")

	if (apply) {
		if (!expectProject) {
			console.error("Refusing to write: pass --expect-project <ref> for the target database.")
			process.exit(1)
		}
		if (expectProject !== projectRef) {
			console.error(
				`Refusing to write: connected project is ${projectRef ?? "unknown"}, expected ${expectProject}.`
			)
			process.exit(1)
		}
		if (process.env.CONFIRM_FORCE_KYC_REVERIFY !== "yes") {
			console.error("Refusing to write: set CONFIRM_FORCE_KYC_REVERIFY=yes.")
			process.exit(1)
		}
	} else if (expectProject && expectProject !== projectRef) {
		console.warn(
			`Warning: connected project is ${projectRef ?? "unknown"}, but --expect-project is ${expectProject}.\n`
		)
	}

	const db = createDBClient(connectionString)

	const [enpRows, clientRows] = await Promise.all([
		db
			.select({ userId: enpProfiles.userId, email: users.email })
			.from(enpProfiles)
			.innerJoin(users, eq(users.id, enpProfiles.userId))
			.where(enpTargets),
		db
			.select({ userId: clientProfiles.userId, email: users.email })
			.from(clientProfiles)
			.innerJoin(users, eq(users.id, clientProfiles.userId))
			.where(clientTargets),
	])

	const uniqueUsers = new Set([...enpRows, ...clientRows].map(r => r.userId))
	console.log(`ENP profiles to reset:    ${enpRows.length}`)
	console.log(`Client profiles to reset: ${clientRows.length}`)
	console.log(`Distinct users affected:  ${uniqueUsers.size}`)
	if (enpRows.length > 0) {
		console.log(
			`\nSample ENPs:\n${enpRows
				.slice(0, SAMPLE_SIZE)
				.map(r => `  - ${r.email}`)
				.join("\n")}`
		)
	}
	if (clientRows.length > 0) {
		console.log(
			`\nSample clients:\n${clientRows
				.slice(0, SAMPLE_SIZE)
				.map(r => `  - ${r.email}`)
				.join("\n")}`
		)
	}

	if (!apply) {
		console.log("\nDry run only. Nothing was written.")
		return
	}

	const now = new Date()
	const set = {
		identityStatus: "unverified" as const,
		identityVerifiedAt: null,
		identityLastExpiredAt: now,
		identityReverifyReason: REASON,
		// The KYC reconcile job replays the latest successful transaction for unverified profiles;
		// pointing at the old pre-dedupe KYC would silently restore `verified`.
		latestHypervergeTxnId: null,
		updatedAt: now,
	}

	const result = await db.transaction(async tx => {
		const enpReset = await tx
			.update(enpProfiles)
			.set(set)
			.where(enpTargets)
			.returning({ userId: enpProfiles.userId, subOrgId: enpProfiles.subOrgId })
		const clientReset = await tx
			.update(clientProfiles)
			.set(set)
			.where(clientTargets)
			.returning({ userId: clientProfiles.userId, subOrgId: clientProfiles.subOrgId })

		const audits = [
			...enpReset.map(r => ({ ...r, targetTable: "enp_profiles" })),
			...clientReset.map(r => ({ ...r, targetTable: "client_profiles" })),
		].map(r => ({
			id: randomUUID(),
			actorUserId: null,
			subOrgId: r.subOrgId ?? null,
			eventType: EVENT_TYPE,
			targetTable: r.targetTable,
			targetId: r.userId,
			payload: { reason: REASON },
			occurredAt: now,
		}))
		if (audits.length > 0) await tx.insert(auditEvents).values(audits)

		return { enp: enpReset.length, client: clientReset.length }
	})

	console.log(`\nReset ${result.enp} ENP and ${result.client} client profile(s).`)
	console.log("Affected users see the new-verification-flow notice on their next profile load.")
}

main()
	.catch(err => {
		console.error(err)
		process.exitCode = 1
	})
	.finally(async () => {
		if (process.env.DATABASE_URL) await getDBPool(process.env.DATABASE_URL.trim()).end()
	})
