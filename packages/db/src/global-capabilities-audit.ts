import { pathToFileURL } from "node:url"

import pg from "pg"

export type GlobalCapabilitiesAuditSeverity = "error" | "warning"

export type GlobalCapabilitiesAuditCheck = {
	id: string
	label: string
	severity: GlobalCapabilitiesAuditSeverity
	sql: string
}

export type GlobalCapabilitiesAuditFinding = {
	id: string
	label: string
	severity: GlobalCapabilitiesAuditSeverity
	count: number
}

export type GlobalCapabilitiesAuditSummary = {
	hasFailures: boolean
	failureCount: number
	warningCount: number
	totalIssueCount: number
}

export const globalCapabilitiesAuditChecks: GlobalCapabilitiesAuditCheck[] = [
	{
		id: "active_users_missing_global_profile_row",
		label: "active users reference a missing global profile row",
		severity: "error",
		sql: `
			select count(*)::int as count
			from users u
			left join global_profiles gp on gp.id = u.global_profile_id
			where u.deleted_at is null
				and u.global_profile_id is not null
				and gp.id is null
		`,
	},
	{
		id: "provider_accounts_split_across_global_profiles",
		label: "provider accounts linked to multiple global profiles",
		severity: "error",
		sql: `
			select count(*)::int as count
			from (
				select provider_id, account_id
				from global_profile_accounts
				group by provider_id, account_id
				having count(distinct global_profile_id) > 1
			) split_accounts
		`,
	},
	{
		id: "global_profiles_with_duplicate_qredit_wallets",
		label: "global profiles with duplicate Qredit wallets",
		severity: "error",
		sql: `
			select count(*)::int as count
			from (
				select global_profile_id
				from global_profile_qredit_wallets
				group by global_profile_id
				having count(*) > 1
			) duplicate_wallets
		`,
	},
	{
		id: "verified_platform_identity_missing_global_projection",
		label: "verified platform identities without global projection",
		severity: "error",
		sql: `
			with verified_platform_identities as (
				select distinct u.global_profile_id
				from users u
				join client_profiles cp on cp.user_id = u.id
				where u.deleted_at is null
					and u.global_profile_id is not null
					and cp.identity_status = 'verified'
				union
				select distinct u.global_profile_id
				from users u
				join enp_profiles ep on ep.user_id = u.id
				where u.deleted_at is null
					and u.global_profile_id is not null
					and ep.identity_status = 'verified'
				union
				select distinct u.global_profile_id
				from users u
				where u.deleted_at is null
					and u.global_profile_id is not null
					and u.kyc_bypass = true
			)
			select count(*)::int as count
			from verified_platform_identities vpi
			left join global_profile_identity_statuses gis
				on gis.global_profile_id = vpi.global_profile_id
				and (gis.identity_status = 'verified' or gis.kyc_bypass = true)
			where gis.global_profile_id is null
		`,
	},
	{
		id: "active_platform_enp_missing_global_projection",
		label: "active platform ENP rows without global projection",
		severity: "error",
		sql: `
			with active_platform_enps as (
				select distinct u.global_profile_id
				from users u
				join enp_profiles ep on ep.user_id = u.id
				where u.deleted_at is null
					and u.global_profile_id is not null
					and ep.certificate_status = 'certified'
					and coalesce(ep.sc_commission_status, 'active') not in (
						'inactive',
						'cancelled',
						'revoked',
						'disqualified'
					)
			)
			select count(*)::int as count
			from active_platform_enps ape
			left join global_profile_enp_statuses ges
				on ges.global_profile_id = ape.global_profile_id
				and ges.status = 'active'
			where ges.global_profile_id is null
		`,
	},
]

export function summarizeGlobalCapabilitiesAuditFindings(
	findings: readonly GlobalCapabilitiesAuditFinding[]
): GlobalCapabilitiesAuditSummary {
	let failureCount = 0
	let warningCount = 0
	let totalIssueCount = 0

	for (const finding of findings) {
		if (finding.count === 0) continue
		totalIssueCount += finding.count
		if (finding.severity === "error") failureCount += finding.count
		else warningCount += finding.count
	}

	return {
		hasFailures: failureCount > 0,
		failureCount,
		warningCount,
		totalIssueCount,
	}
}

export function formatGlobalCapabilitiesAuditReport(
	findings: readonly GlobalCapabilitiesAuditFinding[]
): string {
	const summary = summarizeGlobalCapabilitiesAuditFindings(findings)
	const header = summary.hasFailures
		? "Global capabilities audit failed"
		: "Global capabilities audit passed"
	const lines = [
		header,
		`errors=${summary.failureCount} warnings=${summary.warningCount} total=${summary.totalIssueCount}`,
		"",
		"severity\tcount\tcheck\tlabel",
	]

	for (const finding of findings) {
		lines.push(`${finding.severity}\t${finding.count}\t${finding.id}\t${finding.label}`)
	}

	return lines.join("\n")
}

export async function runGlobalCapabilitiesAudit(
	connectionString = process.env.DATABASE_URL
): Promise<GlobalCapabilitiesAuditFinding[]> {
	if (!connectionString) {
		throw new Error("DATABASE_URL is required")
	}

	const client = new pg.Client({ connectionString })
	await client.connect()

	try {
		await client.query("begin read only")
		const findings: GlobalCapabilitiesAuditFinding[] = []

		for (const check of globalCapabilitiesAuditChecks) {
			const result = await client.query<{ count: number | string }>(check.sql)
			const rawCount = result.rows.at(0)?.count ?? 0
			const count = typeof rawCount === "number" ? rawCount : Number.parseInt(rawCount, 10)
			findings.push({
				id: check.id,
				label: check.label,
				severity: check.severity,
				count: Number.isFinite(count) ? count : 0,
			})
		}

		await client.query("rollback")
		return findings
	} catch (error) {
		await client.query("rollback").catch(() => undefined)
		throw error
	} finally {
		await client.end()
	}
}

async function main() {
	const findings = await runGlobalCapabilitiesAudit()
	const report = formatGlobalCapabilitiesAuditReport(findings)
	console.log(report)

	if (summarizeGlobalCapabilitiesAuditFindings(findings).hasFailures) {
		process.exitCode = 1
	}
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
	main().catch(error => {
		console.error(error instanceof Error ? error.message : error)
		process.exitCode = 1
	})
}
