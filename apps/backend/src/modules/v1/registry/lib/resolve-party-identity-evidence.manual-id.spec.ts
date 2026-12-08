import { getTableName } from "drizzle-orm"

import type { RegistryAct } from "@repo/contracts"

import { db } from "@/common/database/database.client"

import { resolvePartyIdentityEvidenceForActs } from "./resolve-party-identity-evidence"

jest.mock("@/common/database/database.client", () => ({
	db: { select: jest.fn() },
}))

type Row = Record<string, unknown>

function chain(rows: Row[]) {
	const self: Record<string, unknown> = {}
	for (const method of ["where", "orderBy", "limit", "leftJoin", "innerJoin"]) {
		self[method] = () => self
	}
	self.then = (resolve: (value: Row[]) => unknown, reject?: (error: unknown) => unknown) =>
		Promise.resolve(rows).then(resolve, reject)
	return self
}

function installDb(tables: Record<string, Row[]>) {
	;(db.select as jest.Mock).mockImplementation(() => ({
		from: (table: unknown) => chain(tables[getTableName(table as never)] ?? []),
	}))
}

const act = {
	id: "act-1",
	appointmentId: "appt-1",
	documentFileObjectId: "file-1",
	enpId: "enp-1",
} as unknown as RegistryAct

describe("notarial book party ID evidence from a manual ID", () => {
	it("reads the ID type and number from an admin_manual row that has no HyperVerge ID", async () => {
		installDb({
			meeting_signature_requests: [
				{
					appointmentId: "appt-1",
					documentFileObjectId: "file-1",
					signerUserId: "user-1",
					signerRole: "principal",
				},
			],
			client_profiles: [{ userId: "user-1", txnId: "manual-1" }],
			enp_profiles: [],
			hyperverge_transactions: [
				{
					id: "manual-1",
					userId: "user-1",
					hvTransactionId: null,
					rawResponseJson: {
						source: "admin_manual",
						workflowKind: "onboarding",
						documentType: "Barangay ID",
					},
					ocrJson: {
						source: "admin_manual",
						modules: [],
						mergedFields: { idType: "Barangay ID", idNumber: "BRGY-0042" },
					},
				},
			],
			users: [
				{
					userId: "user-1",
					email: "juan@example.com",
					clientFirst: "Juan",
					clientLast: "Dela Cruz",
					enpFirst: null,
					enpLast: null,
				},
			],
		})
		const kycLogs = { getKycLogs: jest.fn() }
		const [out] = await resolvePartyIdentityEvidenceForActs([act], kycLogs as never)
		expect(out?.partyIdentityEvidence).toEqual([
			{
				name: "Juan Dela Cruz",
				role: "principal",
				governmentIdType: "Barangay ID",
				governmentIdNumber: "BRGY-0042",
			},
		])
		expect(kycLogs.getKycLogs).not.toHaveBeenCalled()
	})

	it("still ignores a HyperVerge row with no transaction ID", async () => {
		installDb({
			meeting_signature_requests: [
				{
					appointmentId: "appt-1",
					documentFileObjectId: "file-1",
					signerUserId: "user-1",
					signerRole: "principal",
				},
			],
			client_profiles: [{ userId: "user-1", txnId: "hv-1" }],
			enp_profiles: [],
			hyperverge_transactions: [
				{
					id: "hv-1",
					userId: "user-1",
					hvTransactionId: null,
					rawResponseJson: { workflowKind: "onboarding", documentType: "dl" },
					ocrJson: { mergedFields: { idNumber: "DL-1" } },
				},
			],
			users: [],
		})
		const [out] = await resolvePartyIdentityEvidenceForActs([act], {
			getKycLogs: jest.fn(),
		} as never)
		expect(out?.partyIdentityEvidence?.[0]?.governmentIdType).toBe("—")
		expect(out?.partyIdentityEvidence?.[0]?.governmentIdNumber).toBeNull()
	})
})
