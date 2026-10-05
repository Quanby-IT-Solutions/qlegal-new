import assert from "node:assert/strict"
import { describe, it } from "node:test"

import {
	formatAuditReport,
	platformIsolationAuditChecks,
	summarizeAuditFindings,
} from "./platform-isolation-audit.js"

describe("platform isolation audit", () => {
	it("covers the platform boundary classes required by the plan", () => {
		const checkIds = new Set(platformIsolationAuditChecks.map(check => check.id))

		for (const id of [
			"users_missing_platform",
			"client_profiles_missing_platform",
			"enp_profiles_missing_platform",
			"sub_orgs_missing_platform",
			"client_profile_user_platform_mismatch",
			"enp_profile_sub_org_platform_mismatch",
			"file_object_owner_sub_org_platform_mismatch",
			"document_review_request_workspace_platform_mismatch",
			"appointment_workspace_platform_mismatch",
			"quicksign_project_appointment_platform_mismatch",
		]) {
			assert.equal(checkIds.has(id), true, `missing audit check ${id}`)
		}
	})

	it("marks non-zero error findings as failures", () => {
		const summary = summarizeAuditFindings([
			{
				id: "users_missing_platform",
				label: "active users without platform_id",
				severity: "error",
				count: 1,
			},
			{
				id: "dm_conversations_missing_platform",
				label: "DM conversations without platform_id",
				severity: "warning",
				count: 0,
			},
		])

		assert.equal(summary.hasFailures, true)
		assert.equal(summary.failureCount, 1)
		assert.equal(summary.warningCount, 0)
	})

	it("formats a passing report with zero findings", () => {
		const report = formatAuditReport([
			{
				id: "users_missing_platform",
				label: "active users without platform_id",
				severity: "error",
				count: 0,
			},
		])

		assert.match(report, /Platform isolation audit passed/)
		assert.match(report, /users_missing_platform/)
	})
})
