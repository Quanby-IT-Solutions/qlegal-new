import { render, screen } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { brand } from "@/core/brand/brand"

import { fetchVerificationTrailExport } from "../lib/verification-trail-client"
import { QsignVerificationTrailPrint } from "./qsign-verification-trail-print"

vi.mock("../lib/verification-trail-client", () => ({
	fetchVerificationTrailExport: vi.fn(),
	TRAIL_ACTIVITY_OPTIONS: [],
}))

const fetchExport = vi.mocked(fetchVerificationTrailExport)

describe("QsignVerificationTrailPrint", () => {
	beforeEach(() => {
		fetchExport.mockResolvedValue({
			document: {
				verificationCode: "QS-1",
				title: "Deed of Sale",
				enbEntryNumber: null,
				notarialRegistryId: null,
				scSyncStatus: "pending",
				entryVoided: false,
			},
			exportedAt: "2026-11-15T12:00:00.000Z",
			exportedBy: "Nora Reyes (ENP)",
			filters: { activity: null, from: null, to: null },
			entries: [],
			truncated: false,
		})
	})

	it("ends the print subtitle on the canonical brand name", async () => {
		render(<QsignVerificationTrailPrint code="QS-1" filters={{}} />)
		const subtitle = await screen.findByText(`Electronically notarized document · ${brand.name}`)
		expect(subtitle.textContent).toBe(`Electronically notarized document · ${brand.name}`)
		expect(subtitle.textContent?.endsWith(brand.name)).toBe(true)
	})
})
