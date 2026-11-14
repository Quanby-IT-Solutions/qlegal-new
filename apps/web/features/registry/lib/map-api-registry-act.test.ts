import { describe, expect, it } from "vitest"

import type { RegistryAct as RegistryActApi } from "@repo/contracts"

import { mapApiRegistryActToRow } from "./map-api-registry-act"

function apiAct(feeRemarks: string | null, feePhp = 330): RegistryActApi {
	return {
		id: "act-1",
		enpId: "enp-1",
		actNumber: "ACT-2026-001",
		entryNumber: "1-1-1-2026",
		completionStatus: "completed",
		actType: "acknowledgment",
		title: "Affidavit",
		parties: [{ name: "A", role: "principal" }],
		executedAt: "2026-01-01T12:00:00.000Z",
		scStatus: "draft",
		bookNo: "10",
		pageNo: "11",
		feePhp,
		feeRemarks,
		storageExpiresAt: "2026-04-01T12:00:00.000Z",
		storageStatus: "active",
		storageDaysRemaining: 60,
	} as RegistryActApi
}

describe("mapApiRegistryActToRow fee remarks", () => {
	it("keeps remarks on a row whose fee is above ₱0", () => {
		const row = mapApiRegistryActToRow(apiAct("  Collected at the office  "))
		expect(row.fee).toBe(330)
		expect(row.feeRemarks).toBe("Collected at the office")
	})

	it("maps a blank note to null so the book can show Completed without storing it", () => {
		const row = mapApiRegistryActToRow(apiAct("  ", 0))
		expect(row.fee).toBe(0)
		expect(row.quotedFeePhp).toBe(0)
		expect(row.feeRemarks).toBeNull()
	})

	it("keeps a missing quote fee distinct from a waived zero and copies eDST", () => {
		const waived = mapApiRegistryActToRow({ ...apiAct(null, 0), edstAmountPhp: 30 })
		expect(waived.fee).toBe(0)
		expect(waived.quotedFeePhp).toBe(0)
		expect(waived.edstAmountPhp).toBe(30)

		const legacy = mapApiRegistryActToRow({ ...apiAct(null), feePhp: null })
		expect(legacy.fee).toBe(0)
		expect(legacy.quotedFeePhp).toBeNull()
		expect(legacy.edstAmountPhp).toBeNull()
	})

	it("keeps each principal and witness address from their own profile", () => {
		const row = mapApiRegistryActToRow({
			...apiAct(null),
			parties: [
				{
					name: "Ana Cruz",
					role: "principal",
					address: {
						homeStreet: "12 Mabini St",
						barangay: "San Roque",
						cityProvince: "Quezon City",
					},
				},
				{
					name: "Jose Reyes",
					role: "witness",
					address: {
						homeStreet: "8 Luna St",
						barangay: "Poblacion",
						cityProvince: "Makati",
					},
				},
				{ name: "Atty. Vega", role: "Notary" },
			],
		})
		expect(row.principals).toEqual([
			{
				name: "Ana Cruz",
				role: "principal",
				address: "12 Mabini St, San Roque, Quezon City",
			},
		])
		expect(row.witnesses).toEqual(["Jose Reyes"])
		expect(row.witnessAddressByName).toEqual({
			"jose reyes": "8 Luna St, Poblacion, Makati",
		})
	})

	it("keeps the purpose the client entered at upload", () => {
		const row = mapApiRegistryActToRow({
			...apiAct(null),
			purposeOfNotarization: "  Bank requirement  ",
		})
		expect(row.purposeOfNotarization).toBe("Bank requirement")
	})
})

describe("mapApiRegistryActToRow location (QUA-622)", () => {
	it("prefers the lobby geolocation", () => {
		const row = mapApiRegistryActToRow({
			...apiAct(null),
			notarizationLocation: " Within the Philippines (Pasay City) ",
			appointmentLocation: "Makati City",
		})
		expect(row.location).toBe("Within the Philippines (Pasay City)")
	})

	it("uses the appointment's location when there is no geolocation", () => {
		const row = mapApiRegistryActToRow({ ...apiAct(null), appointmentLocation: "  Makati City " })
		expect(row.location).toBe("Makati City")
		expect(row.appointmentLocation).toBe("Makati City")
	})

	it("says all parties are within the Philippines when both are empty, never Book and Page", () => {
		for (const empty of [undefined, null, "  "]) {
			const row = mapApiRegistryActToRow({
				...apiAct(null),
				notarizationLocation: empty,
				appointmentLocation: empty,
			})
			expect(row.location).toBe("All parties are within the Philippines")
			expect(row.location).not.toMatch(/Book|Page/)
		}
	})
})
