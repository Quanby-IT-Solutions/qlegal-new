import { describe, expect, it } from "vitest"

import type { AppointmentEdstDocument } from "@repo/contracts"

import {
	applySharedReceiptFields,
	certificateEdstAmountPhp,
	documentOrdinalLabel,
	documentStampsComplete,
	draftFromDocument,
	edstStatusLabel,
	edstTileStatus,
	isDraftCompleteForSave,
	isDraftReadyToSave,
	previewChipLabel,
	quotedAmountPhp,
	stampsForSave,
	type EdstReceiptDraft,
} from "./edst-receipt-draft"

const baseDocument: AppointmentEdstDocument = {
	fileObjectId: "file-1",
	displayName: "Affidavit of Loss",
	documentType: "Affidavit",
	edstCount: 1,
	quotedAmountPhp: 30,
	amountPhp: 30,
	atcCode: "DST114",
	transactionNo: null,
	paidAt: null,
	entryNumber: "15-003-11-2026",
	entryNumberLocked: false,
}

const completeDraft: EdstReceiptDraft = {
	transactionNo: "25-0000184-0000417",
	paidAt: { date: "2026-11-01", time: "09:10" },
	saveError: null,
}

describe("edst receipt drafts", () => {
	it("labels documents as Document n of N and numbers preview chips", () => {
		expect(documentOrdinalLabel(2, 30)).toBe("Document 3 of 30")
		expect(previewChipLabel(2, "notarization-logs-2026-11-10.pdf")).toBe(
			"#3 notarization-logs-2026-11-10.pdf"
		)
	})

	it("classifies tile status as empty, partial, ready, complete, or error", () => {
		const empty = draftFromDocument(baseDocument)
		expect(edstTileStatus(baseDocument, empty)).toBe("empty")

		expect(
			edstTileStatus(baseDocument, {
				transactionNo: "25-0000184-0000417",
				paidAt: { date: "", time: "" },
			})
		).toBe("partial")

		expect(edstTileStatus(baseDocument, completeDraft)).toBe("ready")
		expect(edstStatusLabel("ready")).toBe("Filled, not saved")
		expect(isDraftReadyToSave(baseDocument, completeDraft)).toBe(true)
		expect(edstStatusLabel("partial")).toBe("Partial")

		const saved: AppointmentEdstDocument = {
			...baseDocument,
			transactionNo: completeDraft.transactionNo,
			paidAt: "2026-11-01T01:10:00.000Z",
			entryNumberLocked: true,
		}
		expect(edstTileStatus(saved, draftFromDocument(saved))).toBe("complete")

		expect(
			edstTileStatus(baseDocument, {
				...completeDraft,
				paidAt: { date: "2099-01-01", time: "09:10" },
			})
		).toBe("error")

		expect(
			edstTileStatus(baseDocument, { ...completeDraft, saveError: "Could not save eDST details." })
		).toBe("error")

		expect(edstTileStatus({ ...baseDocument, amountPhp: null, atcCode: null }, completeDraft)).toBe(
			"error"
		)
	})

	it("expands one shared amount/ATC across edstCount for save", () => {
		const multi: AppointmentEdstDocument = {
			...baseDocument,
			edstCount: 2,
			stamps: [{ amountPhp: 30, atcCode: "DS114" }],
			quotedAmountPhp: 30,
			amountPhp: 30,
			atcCode: "DS114",
		}
		expect(stampsForSave(multi)).toEqual([
			{ amountPhp: 30, atcCode: "DS114" },
			{ amountPhp: 30, atcCode: "DS114" },
		])
		expect(documentStampsComplete(multi)).toBe(true)
		expect(certificateEdstAmountPhp(multi)).toBe(60)
		expect(isDraftCompleteForSave(multi, completeDraft)).toBe(true)
	})

	it("keeps a full stamps array and uses the sum on the certificate", () => {
		const multi: AppointmentEdstDocument = {
			...baseDocument,
			edstCount: 2,
			stamps: [
				{ amountPhp: 30, atcCode: "DS114" },
				{ amountPhp: 30, atcCode: "DS114" },
			],
			quotedAmountPhp: 60,
			amountPhp: 60,
			atcCode: "DS114",
		}
		expect(stampsForSave(multi)).toEqual([
			{ amountPhp: 30, atcCode: "DS114" },
			{ amountPhp: 30, atcCode: "DS114" },
		])
		expect(certificateEdstAmountPhp(multi)).toBe(60)
	})

	it("applies shared transaction and payment time without touching amount or ATC", () => {
		const draft = draftFromDocument(baseDocument)
		const next = applySharedReceiptFields(draft, {
			transactionNo: "25-0000184-0000999",
			paidAt: { date: "2026-11-03", time: "03:24" },
		})

		expect(next.transactionNo).toBe("25-0000184-0000999")
		expect(next.paidAt).toEqual({ date: "2026-11-03", time: "03:24" })
		expect(quotedAmountPhp(baseDocument)).toBe(30)
		expect(baseDocument.amountPhp).toBe(30)
		expect(baseDocument.atcCode).toBe("DST114")
		expect(baseDocument.entryNumber).toBe("15-003-11-2026")
		expect(isDraftCompleteForSave(baseDocument, next)).toBe(true)
		expect(edstTileStatus(baseDocument, next)).toBe("ready")
		expect(isDraftReadyToSave(baseDocument, next)).toBe(true)
		expect("amountPhp" in next).toBe(false)
		expect("atcCode" in next).toBe(false)
		expect("entryNumber" in next).toBe(false)
	})
})
