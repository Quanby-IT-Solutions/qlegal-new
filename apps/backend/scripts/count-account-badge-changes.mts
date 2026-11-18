/**
 * T-008 §3.7 (Rev 2 F4) data report: how many accounts' Client / Lawyer / ENP label would change
 * if the label moved from today's `resolveAccountRoleBadge` (ENP needs course + approved
 * certificate + Roll + NPN + open commission + unblocked SC) to `resolveAccountRole` (ENP ⇔
 * approved certificate). Read-only; prints counts by transition only (no names or ids).
 *
 * This round keeps the shipped label; this count is for Ken before switching it.
 *
 * Usage (from apps/backend; local DB only):
 *   node --import tsx scripts/count-account-badge-changes.mts [--db <postgres-url>]
 */
import pg from "pg"

import {
	evaluateNotarizationEligibility,
	resolveAccountRole,
	resolveAccountRoleBadge,
} from "@repo/contracts"

const { Pool, types } = pg
types.setTypeParser(1114, (value: string) => new Date(`${value.replace(" ", "T")}Z`))

function arg(flag: string): string | undefined {
	const i = process.argv.indexOf(flag)
	return i >= 0 ? process.argv[i + 1] : undefined
}

async function main() {
	const url = arg("--db") ?? "postgres://postgres:@localhost:5432/q-legal-new"
	const host = new URL(url).hostname
	if (!["localhost", "127.0.0.1", "[::1]"].includes(host)) {
		throw new Error(`Refusing non-local database host ${host} (local DB only)`)
	}
	const pool = new Pool({ connectionString: url, max: 1 })
	try {
		const { rows } = await pool.query(`
			select u.platform_role, e.user_id is not null as has_enp, e.roll_no, e.npn_commission_no,
				e.course_completed_at, e.commission_certificate_status, e.sc_commission_status,
				e.commission_valid_until, e.lawyer_verification_status
			from users u left join enp_profiles e on e.user_id = u.id
			where u.deleted_at is null
		`)
		const transitions: Record<string, number> = {}
		const paused: Record<string, number> = {}
		let approvedWithoutCourse = 0
		for (const r of rows) {
			const signals = {
				hasEnpProfile: Boolean(r.has_enp),
				rollNumber: r.roll_no,
				npnCommissionNo: r.npn_commission_no,
				courseCompletedAt: r.course_completed_at,
				commissionCertificateStatus: r.commission_certificate_status,
				scCommissionStatus: r.sc_commission_status,
				commissionValidUntil: r.commission_valid_until,
				lawyerVerificationStatus: r.lawyer_verification_status,
			}
			const before = resolveAccountRoleBadge(signals)
			const after = resolveAccountRole(signals)
			const key = `${before}→${after}`
			transitions[key] = (transitions[key] ?? 0) + 1
			const eligibility = evaluateNotarizationEligibility(signals)
			if (after === "enp" && !eligibility.available) {
				paused[eligibility.reason] = (paused[eligibility.reason] ?? 0) + 1
			}
			if (r.commission_certificate_status === "approved" && !r.course_completed_at) {
				approvedWithoutCourse += 1
			}
		}
		const changed = Object.entries(transitions)
			.filter(([k]) => k.split("→")[0] !== k.split("→")[1])
			.reduce((n, [, v]) => n + v, 0)
		console.log(
			JSON.stringify(
				{
					database: new URL(url).pathname.slice(1),
					accounts: rows.length,
					labelChanges: changed,
					transitions,
					newEnpWithNotarizationPaused: paused,
					approvedCertificateWithoutCourse: approvedWithoutCourse,
				},
				null,
				2
			)
		)
	} finally {
		await pool.end()
	}
}

void main().catch(error => {
	console.error(error instanceof Error ? error.message : error)
	process.exit(1)
})
