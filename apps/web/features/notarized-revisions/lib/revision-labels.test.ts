import { describe, expect, it } from "vitest"

import {
	AFFIANT_FIELD_LABELS,
	autosaveLabel,
	revisionColumn,
	scUploadBadge,
	scUploadPhrase,
	signatureStatusLabel,
	SYSTEM_FIELD_LABELS,
} from "./revision-labels"

describe("SC upload labels", () => {
	it("shows re-upload pending and failed distinctly", () => {
		expect(scUploadBadge("reupload_pending", "synced")).toEqual({
			label: "SC pending",
			variant: "outline",
			muted: false,
		})
		expect(scUploadBadge("reupload_failed", "synced").variant).toBe("destructive")
		expect(scUploadPhrase("reupload_failed", "synced")).toBe("SC re-upload failed")
		expect(scUploadPhrase("reupload_pending", null)).toBe("SC re-upload pending")
	})

	it("T-015b: SC failed > SC pending > SC record differs > Synced", () => {
		expect(scUploadBadge("reupload_failed", "synced", true).label).toBe("SC failed")
		expect(scUploadBadge("reupload_pending", "synced", true).label).toBe("SC pending")
		expect(scUploadBadge("uploaded", "synced", true)).toMatchObject({
			label: "SC record differs",
			warning: true,
			muted: false,
		})
		expect(scUploadBadge("uploaded", "synced", false).label).toBe("Synced")
	})

	it("keeps quiet statuses muted", () => {
		expect(scUploadBadge("uploaded", null)).toMatchObject({ label: "Synced", muted: true })
		expect(scUploadBadge(null, null)).toMatchObject({ label: "Not sent", muted: true })
	})
})

describe("version labels", () => {
	it("labels the original, platform-sealed and unsealed copies", () => {
		expect(
			signatureStatusLabel({ revisionNumber: 0, platformSealed: true, padesLevel: null })
		).toBe("ENP + platform seal")
		expect(
			signatureStatusLabel({ revisionNumber: 1, platformSealed: true, padesLevel: "B-LT" })
		).toBe("Platform-sealed (B-LT)")
		expect(
			signatureStatusLabel({ revisionNumber: 1, platformSealed: false, padesLevel: null })
		).toBe("Unsealed copy")
	})

	it("marks revised documents", () => {
		expect(revisionColumn(0)).toEqual({ revised: false, label: "Original" })
		expect(revisionColumn(2)).toEqual({ revised: true, label: "r2" })
	})

	it("formats autosave state", () => {
		expect(autosaveLabel("saving", null, 0)).toBe("Saving…")
		expect(autosaveLabel("saved", 1_000, 3_000)).toBe("Saved just now")
		expect(autosaveLabel("saved", 1_000, 31_000)).toBe("Saved 30 seconds ago")
		expect(autosaveLabel("saved", 1_000, 61_000)).toBe("Saved 1 minute ago")
	})

	it("never mentions internal role names", () => {
		const copy = JSON.stringify({ AFFIANT_FIELD_LABELS, SYSTEM_FIELD_LABELS }).toLowerCase()
		expect(copy).not.toContain("maxwell")
	})
})
