/**
 * T-007 scope addition: uploading a commission certificate for a user is superadmin-only, checked
 * with the real `RoleGuard` against the real `FilesController` metadata, and the handler reads
 * only the file as required (the replace flag comes in as a multipart string).
 */
import { BadRequestException, ForbiddenException } from "@nestjs/common"
import { Reflector } from "@nestjs/core"
import { randomBytes } from "node:crypto"

jest.setTimeout(240_000)

type Guard = { canActivate: (ctx: unknown) => Promise<boolean> }
const METHOD = "adminUploadEnpCommissionCertificate"

describe("FilesController admin certificate upload (T-007)", () => {
	let guard: Guard
	let Controller: new (...args: unknown[]) => Record<string, Function>

	beforeAll(async () => {
		process.env.DATABASE_URL ??= "postgres://postgres:@localhost:5432/unused_t007_test"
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
					originalUrl: "/v1/files/admin/enp-commission-certificate-upload",
					qlegalSessionContext: { userId: `u_${role}`, role, subOrgIds: [] },
				}),
			}),
		}
	}

	it("lets a superadmin upload", async () => {
		await expect(guard.canActivate(contextFor("super_admin"))).resolves.toBe(true)
	})

	it.each(["admin", "sub_org_admin", "enp", "client", "secretary"])("refuses a %s", async role => {
		await expect(guard.canActivate(contextFor(role))).rejects.toBeInstanceOf(ForbiddenException)
	})

	describe("handler", () => {
		const file = { mimetype: "application/pdf", size: 10 } as Express.Multer.File
		const req = { qlegalSessionContext: { userId: "sa_1", role: "super_admin" } }
		let service: { adminUploadEnpCommissionCertificateForUser: jest.Mock }
		let controller: Record<string, Function>

		beforeEach(() => {
			service = {
				adminUploadEnpCommissionCertificateForUser: jest
					.fn()
					.mockResolvedValue({ certificate: { status: "approved" }, replaced: false }),
			}
			controller = new Controller(service, { check: jest.fn().mockResolvedValue(undefined) })
		})

		it.each([
			["a missing session", { userId: "law_1" }, {}, null],
			["invalid fields", {}, req, null],
			["the rate limit", { userId: "law_1" }, req, new Error("File upload rate limit exceeded.")],
		])("deletes the temp file when it refuses on %s", async (_, body, request, limitError) => {
			const { existsSync, writeFileSync } = await import("node:fs")
			const { tmpdir } = await import("node:os")
			const { join } = await import("node:path")
			const path = join(tmpdir(), `t007-ctl-${randomBytes(6).toString("hex")}`)
			writeFileSync(path, "%PDF-1.4")
			const check = limitError
				? jest.fn().mockRejectedValue(limitError)
				: jest.fn().mockResolvedValue(undefined)
			controller = new Controller(service, { check })
			await expect(controller[METHOD]!({ ...file, path }, body, request)).rejects.toBeDefined()
			expect(existsSync(path)).toBe(false)
			expect(service.adminUploadEnpCommissionCertificateForUser).not.toHaveBeenCalled()
		})

		it("needs only the file and the user; replace defaults to false", async () => {
			await controller[METHOD]!(file, { userId: "law_1" }, req)
			expect(service.adminUploadEnpCommissionCertificateForUser).toHaveBeenCalledWith({
				actorUserId: "sa_1",
				file,
				fields: { userId: "law_1", replace: false, clearRevocation: false },
			})
		})

		it("passes the replace flag and the expected revision through", async () => {
			await controller[METHOD]!(
				file,
				{ userId: "law_1", replace: "true", expectedRevision: "4" },
				req
			)
			expect(service.adminUploadEnpCommissionCertificateForUser).toHaveBeenCalledWith(
				expect.objectContaining({
					fields: { userId: "law_1", replace: true, clearRevocation: false, expectedRevision: "4" },
				})
			)
		})

		it("passes the clearRevocation flag through", async () => {
			await controller[METHOD]!(file, { userId: "law_1", clearRevocation: "true" }, req)
			expect(service.adminUploadEnpCommissionCertificateForUser).toHaveBeenCalledWith(
				expect.objectContaining({
					fields: { userId: "law_1", replace: false, clearRevocation: true },
				})
			)
		})

		it("refuses a missing file or user before calling the service", async () => {
			await expect(controller[METHOD]!(undefined, { userId: "law_1" }, req)).rejects.toThrow(
				new BadRequestException("Choose the certificate file to upload.")
			)
			await expect(controller[METHOD]!(file, {}, req)).rejects.toBeInstanceOf(BadRequestException)
			expect(service.adminUploadEnpCommissionCertificateForUser).not.toHaveBeenCalled()
		})
	})
})
