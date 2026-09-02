import {
	mergeRegistryActFeePhpForUpdate,
	pickCanonicalRegistryActRow,
	type RegistryActCanonicalRow,
} from "./registry-act-canonical"

function act(overrides: Partial<RegistryActCanonicalRow> & { id: string }): RegistryActCanonicalRow {
	return {
		feePhp: null,
		scExternalRef: null,
		scStatus: "draft",
		description: null,
		documentUrl: null,
		completionStatus: null,
		parties: [{ name: "Pending", role: "principal" }],
		appointmentId: "apt-1",
		updatedAt: new Date("2026-09-01T10:00:00.000Z"),
		...overrides,
	}
}

describe("pickCanonicalRegistryActRow", () => {
	const fileId = "file-abc"
	const description = (dcUuid: string) =>
		`qlegal-dc:${dcUuid}|qlegal-file:${fileId}`

	it("prefers higher appointment fee over SC-synced default-fee duplicate", () => {
		const lowFeeSynced = act({
			id: "low",
			feePhp: 500,
			scExternalRef: "NRID-6a974883c3cf",
			scStatus: "synced",
			documentUrl: "https://example.com/signed.pdf",
			description: description("yliiWYWaBDURMNk"),
			updatedAt: new Date("2026-09-02T12:00:00.000Z"),
		})
		const highFeeDraft = act({
			id: "high",
			feePhp: 50030,
			scStatus: "draft",
			description: description("BiA440UVe5Rkb9W"),
			updatedAt: new Date("2026-09-01T10:00:00.000Z"),
		})

		expect(pickCanonicalRegistryActRow([lowFeeSynced, highFeeDraft]).id).toBe("high")
	})

	it("prefers row matching requested DocOnChain project when fees are equal", () => {
		const older = act({
			id: "older",
			feePhp: 50030,
			description: description("yliiWYWaBDURMNk"),
			updatedAt: new Date("2026-09-01T09:00:00.000Z"),
		})
		const newer = act({
			id: "newer",
			feePhp: 50030,
			description: description("BiA440UVe5Rkb9W"),
			updatedAt: new Date("2026-09-02T09:00:00.000Z"),
		})

		expect(
			pickCanonicalRegistryActRow([older, newer], {
				preferDoconchainProjectUuid: "BiA440UVe5Rkb9W",
			}).id
		).toBe("newer")
	})
})

describe("mergeRegistryActFeePhpForUpdate", () => {
	it("keeps existing fee when sync would apply directory default", () => {
		expect(
			mergeRegistryActFeePhpForUpdate({
				existingFeePhp: 50030,
				resolvedFeePhp: 500,
				defaultFeePhp: 500,
			})
		).toBe(50030)
	})

	it("applies higher resolved fee from appointment document", () => {
		expect(
			mergeRegistryActFeePhpForUpdate({
				existingFeePhp: 500,
				resolvedFeePhp: 50030,
				defaultFeePhp: 500,
			})
		).toBe(50030)
	})
})
