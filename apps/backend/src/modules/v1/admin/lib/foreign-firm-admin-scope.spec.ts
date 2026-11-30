/**
 * T-014 re-review #3 MED-1: sub_org_admin checks outside the admin module use the admin scope
 * (owned orgs + descendants), never a foreign firm the admin joined as a client/ENP or has active.
 * The database is a queued select mock; nothing touches a real DB.
 */

import "@/test-support/signing-spec-env"

import { randomBytes } from "node:crypto"

import type { QlegalSessionContext } from "@/common/session/qlegal-session.types"

// The first service import loads a large module graph.
jest.setTimeout(60_000)

const selectResults: unknown[][] = []
function chain() {
	const node: Record<string, unknown> = {}
	for (const key of ["from", "where", "innerJoin", "leftJoin", "orderBy"]) {
		node[key] = jest.fn(() => node)
	}
	node.limit = jest.fn(async () => selectResults.shift() ?? [])
	return node
}
const select = jest.fn(() => chain())
jest.mock("@/common/database/database.client", () => ({ db: { select } }))

const OWN = "own-firm"
const FOREIGN = "foreign-firm"

/** H1 shape: a company admin who is also a client of FOREIGN, with FOREIGN active. */
const foreignActive = {
	userId: "sub-admin-1",
	sessionId: "s1",
	role: "sub_org_admin",
	subOrgIds: [OWN, FOREIGN],
	adminSubOrgIds: [OWN],
	complianceAuditAccess: false,
	activeContext: "firm",
	activeSubOrgId: FOREIGN,
	availableContexts: { personal: true, firm: { subOrgId: FOREIGN, name: "Foreign" } },
} as QlegalSessionContext

const none = {} as never

describe("T-014 MED-1: a foreign active firm never grants sub_org_admin access", () => {
	beforeAll(() => {
		// Some imports load @repo/auth, which refuses placeholder secrets: throwaway value, this process only.
		process.env.BETTER_AUTH_SECRET = randomBytes(32).toString("hex")
	})

	beforeEach(() => {
		selectResults.length = 0
		select.mockClear()
	})

	it("ENP commission applications: review list and assertCanReview use the admin scope", async () => {
		const { EnpCommissionApplicationsService } =
			await import("@/modules/v1/enp-commission-applications/enp-commission-applications.service")
		const svc = new EnpCommissionApplicationsService(none, none, none, none, none)
		await expect(
			svc.listForReview({ ...foreignActive, adminSubOrgIds: [] } as QlegalSessionContext)
		).resolves.toEqual([])
		expect(select).not.toHaveBeenCalled()

		const review = (subOrgId: string) =>
			(svc as unknown as { assertCanReview: (c: unknown, r: unknown) => void }).assertCanReview(
				foreignActive,
				{ subOrgId }
			)
		expect(() => review(FOREIGN)).toThrow("Access denied")
		expect(() => review(OWN)).not.toThrow()
	})

	it("commission hearings: canAdminHostHearing only for an application in the admin scope", async () => {
		const { CommissionHearingsService } =
			await import("@/modules/v1/commission-hearings/commission-hearings.service")
		const svc = new CommissionHearingsService(none, none, none, none, none) as unknown as {
			canAdminHostHearing: (c: unknown, r: unknown) => Promise<boolean>
		}
		selectResults.push([{ subOrgId: FOREIGN }])
		await expect(svc.canAdminHostHearing(foreignActive, { applicationId: "app-1" })).resolves.toBe(
			false
		)
		selectResults.push([{ subOrgId: OWN }])
		await expect(svc.canAdminHostHearing(foreignActive, { applicationId: "app-1" })).resolves.toBe(
			true
		)
	})

	it("appointment usage read access ignores a foreign workspace / ENP firm", async () => {
		const { canViewAppointmentAsUsageOperator } =
			await import("@/modules/v1/appointments/lib/appointment-operator-read-access")
		await expect(
			canViewAppointmentAsUsageOperator(
				foreignActive,
				{ enpUserId: "enp-1", workspaceSubOrgId: FOREIGN },
				async () => FOREIGN
			)
		).resolves.toBe(false)
		await expect(
			canViewAppointmentAsUsageOperator(
				foreignActive,
				{ enpUserId: "enp-1", workspaceSubOrgId: null },
				async () => OWN
			)
		).resolves.toBe(true)
	})

	it("files: a commission document of a foreign firm's application is not readable", async () => {
		const { FilesService } = await import("@/modules/v1/files/files.service")
		const svc = new FilesService(none, none, none)
		const file = { id: "file-1", subOrgId: "applicant-personal", ownerUserId: "applicant-1" }
		const queue = (applicationSubOrgId: string) => {
			selectResults.push(
				[file],
				[], // no appointment document
				[{ applicationId: "app-1" }],
				[{ applicantUserId: "applicant-1", subOrgId: applicationSubOrgId }],
				[] // no review link
			)
		}
		queue(FOREIGN)
		await expect(svc.getActiveRecordForUser("file-1", foreignActive)).resolves.toBeNull()
		selectResults.length = 0
		queue(OWN)
		await expect(svc.getActiveRecordForUser("file-1", foreignActive)).resolves.toEqual(file)
	})
})
