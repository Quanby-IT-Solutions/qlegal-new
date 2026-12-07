/**
 * Manual government ID images (for IDs HyperVerge does not support) are uploaded by a super admin
 * only, checked with the real `RoleGuard` against the real `FilesController` metadata.
 */
import { BadRequestException, ForbiddenException } from "@nestjs/common"
import { Reflector } from "@nestjs/core"
import { randomBytes } from "node:crypto"

jest.setTimeout(240_000)

type Guard = { canActivate: (ctx: unknown) => Promise<boolean> }
const METHOD = "adminUploadManualIdImage"

describe("FilesController manual ID image upload", () => {
	let guard: Guard
	let Controller: new (...args: unknown[]) => Record<string, Function>

	beforeAll(async () => {
		process.env.DATABASE_URL ??= "postgres://postgres:@localhost:5432/unused_manual_id_test"
		process.env.CORS_ORIGINS ??= "http://localhost"
		process.env.BETTER_AUTH_TRUSTED_ORIGINS ??= "http://localhost"
		process.env.BETTER_AUTH_SECRET ??= randomBytes(24).toString("hex")
		const { RoleGuard } = await import("@/shared/guards/role.guard")
		const { FilesController } = await import("./files.controller")
		jest
			.spyOn(
				RoleGuard.prototype as unknown as { auditDeniedRole: () => Promise<void> },
				"auditDeniedRole"
			)
			.mockResolvedValue(undefined)
		guard = new RoleGuard(new Reflector()) as unknown as Guard
		Controller = FilesController as never
	})

	function contextFor(role: string) {
		const handler = Controller.prototype[METHOD]
		if (!handler) throw new Error(`no handler ${METHOD}`)
		return {
			getHandler: () => handler,
			getClass: () => Controller,
			switchToHttp: () => ({
				getRequest: () => ({
					method: "POST",
					originalUrl: "/v1/files/admin/manual-id-image-upload",
					qlegalSessionContext: { userId: `u_${role}`, role, subOrgIds: [] },
				}),
			}),
		}
	}

	it("lets a super admin upload", async () => {
		await expect(guard.canActivate(contextFor("super_admin"))).resolves.toBe(true)
	})

	it.each(["admin", "maxwell", "sub_org_admin", "enp", "client", "secretary"])(
		"refuses a %s",
		async role => {
			await expect(guard.canActivate(contextFor(role))).rejects.toBeInstanceOf(ForbiddenException)
		}
	)

	describe("handler", () => {
		const req = { qlegalSessionContext: { userId: "sa_1", role: "super_admin" } }
		let service: { adminUploadManualIdImage: jest.Mock }
		let controller: Record<string, Function>

		beforeEach(() => {
			service = {
				adminUploadManualIdImage: jest.fn().mockResolvedValue({ fileObjectId: "fo_1" }),
			}
			controller = new Controller(service, { check: jest.fn().mockResolvedValue(undefined) })
		})

		it("requires a file", async () => {
			await expect(controller[METHOD]!(undefined, { userId: "u1" }, req)).rejects.toBeInstanceOf(
				BadRequestException
			)
		})

		it("deletes the temp file when the user id is missing", async () => {
			const { existsSync, writeFileSync } = await import("node:fs")
			const { tmpdir } = await import("node:os")
			const { join } = await import("node:path")
			const path = join(tmpdir(), `manual-id-${Date.now()}.jpg`)
			writeFileSync(path, "x")
			const file = { path, mimetype: "image/jpeg", size: 1 } as Express.Multer.File
			await expect(controller[METHOD]!(file, {}, req)).rejects.toBeInstanceOf(BadRequestException)
			expect(existsSync(path)).toBe(false)
			expect(service.adminUploadManualIdImage).not.toHaveBeenCalled()
		})

		it("passes the file and target user to the service", async () => {
			const file = { path: "/tmp/none.jpg", mimetype: "image/jpeg", size: 1 } as Express.Multer.File
			await expect(controller[METHOD]!(file, { userId: " u1 " }, req)).resolves.toEqual({
				fileObjectId: "fo_1",
			})
			expect(service.adminUploadManualIdImage).toHaveBeenCalledWith({ targetUserId: "u1", file })
		})
	})
})
