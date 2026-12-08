import { describe, expect, it, vi } from "vitest"

import type { RenotarizationHandoffSibling } from "@/features/registry/lib/renotarization-handoff"

import { reuploadRenotarizationSiblingFiles } from "./seed-renotarization-upload"

function sibling(
	overrides: Partial<RenotarizationHandoffSibling> & Pick<RenotarizationHandoffSibling, "actId">
): RenotarizationHandoffSibling {
	const entryNumber = overrides.entryNumber ?? overrides.actId
	return {
		actId: overrides.actId,
		entryNumber,
		documentFileObjectId:
			"documentFileObjectId" in overrides
				? (overrides.documentFileObjectId ?? null)
				: `src-${overrides.actId}`,
		documentTitle: overrides.documentTitle ?? `Doc-${overrides.actId}.pdf`,
		feeRemarks:
			overrides.feeRemarks ?? `Re-notarization for entry number ${entryNumber}`,
	}
}

describe("reuploadRenotarizationSiblingFiles", () => {
	it("re-uploads every sibling with a source file and maps remarks to new ids", async () => {
		const fetchBlob = vi.fn(async (id: string) => new Blob([`bytes:${id}`], { type: "application/pdf" }))
		const uploadFile = vi.fn(async (file: File) => ({
			fileObjectId: `new-${file.name}`,
		}))

		const result = await reuploadRenotarizationSiblingFiles({
			siblings: [
				sibling({ actId: "a53", entryNumber: "53", documentFileObjectId: "f53" }),
				sibling({ actId: "a54", entryNumber: "54", documentFileObjectId: "f54" }),
				sibling({ actId: "a55", entryNumber: "55", documentFileObjectId: null }),
			],
			fetchBlob,
			uploadFile,
		})

		expect(fetchBlob).toHaveBeenCalledTimes(2)
		expect(uploadFile).toHaveBeenCalledTimes(2)
		expect(result.docs).toHaveLength(2)
		expect(result.failedCount).toBe(1)
		expect(result.remarksByFileObjectId).toEqual({
			"new-Doc-a53.pdf": "Re-notarization for entry number 53",
			"new-Doc-a54.pdf": "Re-notarization for entry number 54",
		})
	})

	it("continues when one download fails", async () => {
		const fetchBlob = vi.fn(async (id: string) => {
			if (id === "bad") throw new Error("gone")
			return new Blob(["ok"], { type: "application/pdf" })
		})
		const uploadFile = vi.fn(async () => ({ fileObjectId: "fresh-1" }))

		const result = await reuploadRenotarizationSiblingFiles({
			siblings: [
				sibling({ actId: "bad", documentFileObjectId: "bad", entryNumber: "1" }),
				sibling({ actId: "good", documentFileObjectId: "good", entryNumber: "2" }),
			],
			fetchBlob,
			uploadFile,
		})

		expect(result.docs).toHaveLength(1)
		expect(result.docs[0]?.fileObjectId).toBe("fresh-1")
		expect(result.failedCount).toBe(1)
		expect(result.remarksByFileObjectId["fresh-1"]).toBe(
			"Re-notarization for entry number 2"
		)
	})
})
