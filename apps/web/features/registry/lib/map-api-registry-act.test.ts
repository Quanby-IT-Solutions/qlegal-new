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

	it("maps a blank note to null so the book can show an em dash", () => {
		const row = mapApiRegistryActToRow(apiAct("  ", 0))
		expect(row.fee).toBe(0)
		expect(row.feeRemarks).toBeNull()
	})

	it("keeps the purpose the client entered at upload", () => {
		const row = mapApiRegistryActToRow({
			...apiAct(null),
			purposeOfNotarization: "  Bank requirement  ",
		})
		expect(row.purposeOfNotarization).toBe("Bank requirement")
	})
})
