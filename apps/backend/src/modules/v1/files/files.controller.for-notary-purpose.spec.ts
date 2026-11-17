import { BadRequestException } from "@nestjs/common"
import { ORPCError } from "@orpc/server"

/**
 * T-007 polish: `/files/for-notary` forwards the booking purpose so a notarization upload is
 * checked against the ENP before anything is stored (see `uploadAppointmentAttachmentForNotary`).
 */
import { randomBytes } from "node:crypto"

jest.setTimeout(240_000)

describe("FilesController /files/for-notary purpose (T-007)", () => {
	let Controller: new (...args: unknown[]) => Record<string, Function>
	let ENP_CANNOT_NOTARIZE_MESSAGE: string

	beforeAll(async () => {
		process.env.DATABASE_URL ??= "postgres://postgres:@localhost:5432/unused_t007_test"
		process.env.CORS_ORIGINS ??= "http://localhost"
		process.env.BETTER_AUTH_TRUSTED_ORIGINS ??= "http://localhost"
		process.env.BETTER_AUTH_SECRET ??= randomBytes(24).toString("hex")
		const { FilesController } = await import("./files.controller")
		Controller = FilesController as never
		;({ ENP_CANNOT_NOTARIZE_MESSAGE } = await import(
			"@/modules/v1/appointments/lib/assert-enp-can-notarize"
		))
	})

	const file = { mimetype: "application/pdf", size: 10 } as Express.Multer.File

	function call(body: Record<string, unknown>, upload?: jest.Mock) {
		const service = {
			uploadAppointmentAttachmentForNotary:
				upload ?? jest.fn().mockResolvedValue({ fileObjectId: "f1" }),
		}
		const controller = new Controller(service, { check: jest.fn().mockResolvedValue(undefined) })
		const req = {
			body,
			query: {},
			qlegalSessionContext: { userId: "client_1", activeContext: "personal" },
		}
		return { service, done: controller.uploadForNotary!(file, req) as Promise<unknown> }
	}

	it.each([
		["notarization", "notarization"],
		["consultation", "consultation"],
		[undefined, undefined],
		["something-else", undefined],
	])("purpose %s is passed on as %s", async (purpose, expected) => {
		const { service, done } = call({ notary_id: "enp_1", ...(purpose ? { purpose } : {}) })
		await done
		expect(service.uploadAppointmentAttachmentForNotary).toHaveBeenCalledWith({
			notaryUserId: "enp_1",
			userId: "client_1",
			file,
			clientActiveContext: "personal",
			appointmentPurpose: expected,
		})
	})

	it("answers a revoked ENP's notarization upload with 400 and the §9 message, not 500", async () => {
		const upload = jest
			.fn()
			.mockRejectedValue(new ORPCError("BAD_REQUEST", { message: ENP_CANNOT_NOTARIZE_MESSAGE }))
		const { done } = call({ notary_id: "enp_revoked", purpose: "notarization" }, upload)
		const error = await done.catch((e: unknown) => e)
		expect(error).toBeInstanceOf(BadRequestException)
		expect((error as BadRequestException).getStatus()).toBe(400)
		expect((error as BadRequestException).message).toBe(ENP_CANNOT_NOTARIZE_MESSAGE)
	})

	it("rethrows any other error unchanged", async () => {
		const other = new ORPCError("FORBIDDEN", { message: "nope" })
		const { done } = call(
			{ notary_id: "enp_1", purpose: "notarization" },
			jest.fn().mockRejectedValue(other)
		)
		await expect(done).rejects.toBe(other)
		const boom = new Error("db down")
		const second = call({ notary_id: "enp_1" }, jest.fn().mockRejectedValue(boom))
		await expect(second.done).rejects.toBe(boom)
	})
})
