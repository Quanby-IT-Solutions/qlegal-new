import { pathToFileURL } from "node:url"

import pg from "pg"

export type AuditSeverity = "error" | "warning"

export type PlatformIsolationAuditCheck = {
	id: string
	label: string
	severity: AuditSeverity
	sql: string
}

export type PlatformIsolationAuditFinding = {
	id: string
	label: string
	severity: AuditSeverity
	count: number
}

export type PlatformIsolationAuditSummary = {
	hasFailures: boolean
	failureCount: number
	warningCount: number
	totalIssueCount: number
}

const missingColumnSql = (tableName: string, columnName: string) => `
select case
	when exists (
		select 1
		from information_schema.columns
		where table_schema = 'public'
			and table_name = '${tableName}'
			and column_name = '${columnName}'
	)
	then 0
	else 1
end::int as count
`

export const platformIsolationAuditChecks: PlatformIsolationAuditCheck[] = [
	{
		id: "users_missing_platform",
		label: "active users without platform_id",
		severity: "error",
		sql: "select count(*)::int as count from users where deleted_at is null and platform_id is null",
	},
	{
		id: "sessions_missing_platform",
		label: "sessions without platform_id",
		severity: "error",
		sql: "select count(*)::int as count from sessions where platform_id is null",
	},
	{
		id: "accounts_missing_platform",
		label: "OAuth accounts without platform_id",
		severity: "error",
		sql: "select count(*)::int as count from accounts where platform_id is null",
	},
	{
		id: "sub_orgs_missing_platform",
		label: "active sub-orgs without platform_id",
		severity: "error",
		sql: "select count(*)::int as count from sub_orgs where deleted_at is null and platform_id is null",
	},
	{
		id: "client_profiles_missing_platform",
		label: "client profiles without platform_id",
		severity: "error",
		sql: "select count(*)::int as count from client_profiles where platform_id is null",
	},
	{
		id: "enp_profiles_missing_platform",
		label: "ENP profiles without platform_id",
		severity: "error",
		sql: "select count(*)::int as count from enp_profiles where platform_id is null",
	},
	{
		id: "appointments_missing_platform_column",
		label: "appointments table is missing platform_id column",
		severity: "error",
		sql: missingColumnSql("appointments", "platform_id"),
	},
	{
		id: "document_review_requests_missing_platform_column",
		label: "document_review_requests table is missing platform_id column",
		severity: "error",
		sql: missingColumnSql("document_review_requests", "platform_id"),
	},
	{
		id: "quicksign_projects_missing_platform_column",
		label: "quicksign_projects table is missing platform_id column",
		severity: "error",
		sql: missingColumnSql("quicksign_projects", "platform_id"),
	},
	{
		id: "client_profile_user_platform_mismatch",
		label: "client profile platform_id differs from its user platform_id",
		severity: "error",
		sql: `
			select count(*)::int as count
			from client_profiles cp
			join users u on u.id = cp.user_id
			where u.deleted_at is null
				and cp.platform_id is distinct from u.platform_id
		`,
	},
	{
		id: "enp_profile_user_platform_mismatch",
		label: "ENP profile platform_id differs from its user platform_id",
		severity: "error",
		sql: `
			select count(*)::int as count
			from enp_profiles ep
			join users u on u.id = ep.user_id
			where u.deleted_at is null
				and ep.platform_id is distinct from u.platform_id
		`,
	},
	{
		id: "client_profile_sub_org_platform_mismatch",
		label: "client profile sub_org_id points to a foreign-platform sub-org",
		severity: "error",
		sql: `
			select count(*)::int as count
			from client_profiles cp
			join sub_orgs so on so.id = cp.sub_org_id
			where so.deleted_at is null
				and cp.platform_id is distinct from so.platform_id
		`,
	},
	{
		id: "client_profile_firm_sub_org_platform_mismatch",
		label: "client profile firm_sub_org_id points to a foreign-platform sub-org",
		severity: "error",
		sql: `
			select count(*)::int as count
			from client_profiles cp
			join sub_orgs so on so.id = cp.firm_sub_org_id
			where so.deleted_at is null
				and cp.platform_id is distinct from so.platform_id
		`,
	},
	{
		id: "enp_profile_sub_org_platform_mismatch",
		label: "ENP profile sub_org_id points to a foreign-platform sub-org",
		severity: "error",
		sql: `
			select count(*)::int as count
			from enp_profiles ep
			join sub_orgs so on so.id = ep.sub_org_id
			where so.deleted_at is null
				and ep.platform_id is distinct from so.platform_id
		`,
	},
	{
		id: "enp_profile_firm_sub_org_platform_mismatch",
		label: "ENP profile firm_sub_org_id points to a foreign-platform sub-org",
		severity: "error",
		sql: `
			select count(*)::int as count
			from enp_profiles ep
			join sub_orgs so on so.id = ep.firm_sub_org_id
			where so.deleted_at is null
				and ep.platform_id is distinct from so.platform_id
		`,
	},
	{
		id: "sub_org_owner_platform_mismatch",
		label: "sub-org owner belongs to a different platform",
		severity: "error",
		sql: `
			select count(*)::int as count
			from sub_orgs so
			join users u on u.id = so.owner_id
			where so.deleted_at is null
				and u.deleted_at is null
				and so.platform_id is distinct from u.platform_id
		`,
	},
	{
		id: "file_object_owner_sub_org_platform_mismatch",
		label: "file object owner belongs to a different platform than its sub-org",
		severity: "error",
		sql: `
			select count(*)::int as count
			from file_objects fo
			join sub_orgs so on so.id = fo.sub_org_id
			join users u on u.id = fo.owner_user_id
			where fo.deleted_at is null
				and so.deleted_at is null
				and u.deleted_at is null
				and so.platform_id is distinct from u.platform_id
		`,
	},
	{
		id: "document_review_request_workspace_platform_mismatch",
		label: "document review workspace sub-org differs from client user platform",
		severity: "error",
		sql: `
			select count(*)::int as count
			from document_review_requests drr
			join users client_user on client_user.id = drr.client_user_id
			join sub_orgs workspace on workspace.id = drr.workspace_sub_org_id
			where client_user.deleted_at is null
				and workspace.deleted_at is null
				and client_user.platform_id is distinct from workspace.platform_id
		`,
	},
	{
		id: "document_review_request_enp_platform_mismatch",
		label: "document review ENP differs from client user platform",
		severity: "error",
		sql: `
			select count(*)::int as count
			from document_review_requests drr
			join users client_user on client_user.id = drr.client_user_id
			join users enp_user on enp_user.id = drr.enp_user_id
			where client_user.deleted_at is null
				and enp_user.deleted_at is null
				and client_user.platform_id is distinct from enp_user.platform_id
		`,
	},
	{
		id: "document_review_file_sub_org_platform_mismatch",
		label: "document review file object sub-org differs from review workspace platform",
		severity: "error",
		sql: `
			select count(*)::int as count
			from document_review_request_files drrf
			join document_review_requests drr on drr.id = drrf.review_request_id
			join file_objects fo on fo.id = drrf.file_object_id
			join sub_orgs file_sub_org on file_sub_org.id = fo.sub_org_id
			join sub_orgs review_workspace on review_workspace.id = drr.workspace_sub_org_id
			where fo.deleted_at is null
				and file_sub_org.deleted_at is null
				and review_workspace.deleted_at is null
				and file_sub_org.platform_id is distinct from review_workspace.platform_id
		`,
	},
	{
		id: "appointment_workspace_platform_mismatch",
		label: "appointment workspace sub-org differs from client user platform",
		severity: "error",
		sql: `
			select count(*)::int as count
			from appointments a
			join users client_user on client_user.id = a.client_user_id
			join sub_orgs workspace on workspace.id = a.workspace_sub_org_id
			where client_user.deleted_at is null
				and workspace.deleted_at is null
				and client_user.platform_id is distinct from workspace.platform_id
		`,
	},
	{
		id: "appointment_enp_platform_mismatch",
		label: "appointment ENP differs from client user platform",
		severity: "error",
		sql: `
			select count(*)::int as count
			from appointments a
			join users client_user on client_user.id = a.client_user_id
			join users enp_user on enp_user.id = a.enp_user_id
			where client_user.deleted_at is null
				and enp_user.deleted_at is null
				and client_user.platform_id is distinct from enp_user.platform_id
		`,
	},
	{
		id: "appointment_document_sub_org_platform_mismatch",
		label: "appointment document file object sub-org differs from appointment workspace platform",
		severity: "error",
		sql: `
			select count(*)::int as count
			from appointment_documents ad
			join appointments a on a.id = ad.appointment_id
			join file_objects fo on fo.id = ad.file_object_id
			join sub_orgs file_sub_org on file_sub_org.id = fo.sub_org_id
			join sub_orgs appointment_workspace on appointment_workspace.id = a.workspace_sub_org_id
			where fo.deleted_at is null
				and file_sub_org.deleted_at is null
				and appointment_workspace.deleted_at is null
				and file_sub_org.platform_id is distinct from appointment_workspace.platform_id
		`,
	},
	{
		id: "quicksign_project_appointment_platform_mismatch",
		label: "QuickSign project ENP differs from linked appointment client platform",
		severity: "error",
		sql: `
			select count(*)::int as count
			from quicksign_projects qp
			join appointments a on a.id = qp.appointment_id
			join users project_enp on project_enp.id = qp.enp_user_id
			join users appointment_client on appointment_client.id = a.client_user_id
			where project_enp.deleted_at is null
				and appointment_client.deleted_at is null
				and project_enp.platform_id is distinct from appointment_client.platform_id
		`,
	},
	{
		id: "quicksign_project_file_platform_mismatch",
		label: "QuickSign project document file sub-org differs from ENP platform",
		severity: "error",
		sql: `
			select count(*)::int as count
			from quicksign_projects qp
			join users enp_user on enp_user.id = qp.enp_user_id
			join file_objects fo on fo.id = qp.document_file_object_id
			join sub_orgs file_sub_org on file_sub_org.id = fo.sub_org_id
			where enp_user.deleted_at is null
				and fo.deleted_at is null
				and file_sub_org.deleted_at is null
				and enp_user.platform_id is distinct from file_sub_org.platform_id
		`,
	},
	{
		id: "dm_conversations_missing_platform",
		label: "DM conversations without platform_id",
		severity: "warning",
		sql: "select count(*)::int as count from dm_conversations where platform_id is null",
	},
	{
		id: "dm_conversation_user_platform_mismatch",
		label: "DM conversation participants differ from conversation platform_id",
		severity: "error",
		sql: `
			select count(*)::int as count
			from dm_conversations dc
			join users low_user on low_user.id = dc.low_user_id
			join users high_user on high_user.id = dc.high_user_id
			where low_user.deleted_at is null
				and high_user.deleted_at is null
				and (
					dc.platform_id is distinct from low_user.platform_id
					or dc.platform_id is distinct from high_user.platform_id
				)
		`,
	},
]

export function summarizeAuditFindings(
	findings: readonly PlatformIsolationAuditFinding[]
): PlatformIsolationAuditSummary {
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

export function formatAuditReport(findings: readonly PlatformIsolationAuditFinding[]): string {
	const summary = summarizeAuditFindings(findings)
	const header = summary.hasFailures
		? "Platform isolation audit failed"
		: "Platform isolation audit passed"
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

export async function runPlatformIsolationAudit(
	connectionString = process.env.DATABASE_URL
): Promise<PlatformIsolationAuditFinding[]> {
	if (!connectionString) {
		throw new Error("DATABASE_URL is required")
	}

	const client = new pg.Client({ connectionString })
	await client.connect()

	try {
		await client.query("begin read only")
		const findings: PlatformIsolationAuditFinding[] = []

		for (const check of platformIsolationAuditChecks) {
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
	const findings = await runPlatformIsolationAudit()
	const report = formatAuditReport(findings)
	console.log(report)

	if (summarizeAuditFindings(findings).hasFailures) {
		process.exitCode = 1
	}
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
	main().catch(error => {
		console.error(error instanceof Error ? error.message : error)
		process.exitCode = 1
	})
}
