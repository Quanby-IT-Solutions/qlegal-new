/**
 * T-015 Guard L1: discarding an "orphan" upload goes through the same notarized-record guard as
 * soft delete, so a sealed/corrected package or archived original is never removed.
 */

import "@/test-support/signing-spec-env"

import { ForbiddenException } from "@nestjs/common"

import { FilesService } from "./files.service"

function files() {
	const svc = Object.create(FilesService.prototype) as FilesService
	const discardStoredUpload = jest
		.spyOn(svc as never, "discardStoredUpload" as never)
		.mockResolvedValue(undefined as never)
	return { svc, discardStoredUpload }
}

describe("FilesService.discardOrphanUpload", () => {
	it("refuses a notarized record and keeps its bytes", async () => {
		const { svc, discardStoredUpload } = files()
		jest
			.spyOn(svc, "assertNotNotarizedRecord")
			.mockRejectedValue(new ForbiddenException("Notarized records cannot be deleted."))
		await expect(svc.discardOrphanUpload("sealed-file")).rejects.toBeInstanceOf(ForbiddenException)
		expect(discardStoredUpload).not.toHaveBeenCalled()
	})

	it("discards a genuine orphan after the guard passes", async () => {
		const { svc, discardStoredUpload } = files()
		const guard = jest.spyOn(svc, "assertNotNotarizedRecord").mockResolvedValue(undefined)
		await svc.discardOrphanUpload("orphan-file")
		expect(guard).toHaveBeenCalledWith("orphan-file")
		expect(discardStoredUpload).toHaveBeenCalledWith("orphan-file")
	})
})
