import { ForbiddenException, NotFoundException, UnauthorizedException } from "@nestjs/common"
import { GUARDS_METADATA } from "@nestjs/common/constants"
import { Reflector } from "@nestjs/core"
import { readdirSync, readFileSync, statSync } from "node:fs"
import { join } from "node:path"

import { ROLES_KEY } from "@/shared/decorators/roles.decorator"
import { QlegalSessionGuard } from "@/shared/guards/qlegal-session.guard"
import { RoleGuard } from "@/shared/guards/role.guard"

const dbInsert = jest.fn().mockReturnValue({ values: jest.fn().mockResolvedValue(undefined) })
jest.mock("@/common/database/database.client", () => ({
	db: { insert: (...a: unknown[]) => dbInsert(...a) },
}))

let flagOn = true
jest.mock("./lib/revision-flags", () => ({
	isDocumentRevisionsEnabled: () => flagOn,
	isStampTextFieldsEnabled: () => false,
}))

jest.mock("@orpc/nest", () => ({ Implement: () => () => undefined }))
jest.mock("@orpc/server", () => ({
	ORPCError: class ORPCError extends Error {},
	implement: () => ({ handler: jest.fn() }),
}))
jest.mock("@/config/api-versions.config", () => ({
	v1: {
		notarizedRevisions: {
			list: {},
			get: {},
			createDraft: {},
			getEditorState: {},
			saveDraft: {},
			discardDraft: {},
			publish: {},
			retryScReupload: {},
		},
	},
}))
jest.mock("@/common/orpc/http-exception-to-orpc", () => ({ rethrowOrpcAsHttpException: jest.fn() }))
jest.mock("./notarized-revisions.service", () => ({
	NotarizedRevisionsService: class NotarizedRevisionsService {},
}))

const { NotarizedRevisionsController } =
	require("./notarized-revisions.controller") as typeof import("./notarized-revisions.controller")
const { NotarizedRevisionsHttpController } =
	require("./notarized-revisions.http.controller") as typeof import("./notarized-revisions.http.controller")
const { DocumentRevisionsFlagGuard } =
	require("./revisions-flag.guard") as typeof import("./revisions-flag.guard")

type Ctor = { prototype: object; name: string }

const HANDLERS: [Ctor, string[]][] = [
	[
		NotarizedRevisionsController,
		[
			"list",
			"get",
			"createDraft",
			"getEditorState",
			"saveDraft",
			"discardDraft",
			"publish",
			"retryScReupload",
		],
	],
	[NotarizedRevisionsHttpController, ["backdrop", "preview", "version"]],
]

const DENIED_ROLES = [
	"admin",
	"maxwell",
	"sub_org_admin",
	"enp",
	"client",
	"secretary",
	"accounting",
	"warehouse",
	"sales",
	"none",
] as const

/** No session at all (signed out). */
function anonymousContext(controller: Ctor, method: string) {
	const handler = (controller.prototype as Record<string, unknown>)[method]
	return {
		getHandler: () => handler,
		getClass: () => controller,
		switchToHttp: () => ({
			getRequest: () => ({
				method: "GET",
				url: `/api/v1/admin/notarized-documents/${method}`,
			}),
		}),
	} as never
}

function context(controller: Ctor, method: string, role: string) {
	const handler = (controller.prototype as Record<string, unknown>)[method]
	return {
		getHandler: () => handler,
		getClass: () => controller,
		switchToHttp: () => ({
			getRequest: () => ({
				method: "GET",
				url: `/api/v1/admin/notarized-documents/${method}`,
				qlegalSessionContext: {
					userId: `${role}-1`,
					sessionId: "session-1",
					role,
					subOrgIds: [],
					complianceAuditAccess: false,
					activeContext: "personal" as const,
					activeSubOrgId: null,
					availableContexts: { personal: true, firm: null },
				},
			}),
		}),
	} as never
}

describe("T-015 Notarized Documents security", () => {
	const guard = new RoleGuard(new Reflector())

	beforeEach(() => {
		flagOn = true
		dbInsert.mockClear()
	})

	for (const [controller, methods] of HANDLERS) {
		describe(controller.name, () => {
			it("runs the flag guard first, then the session guard, then RoleGuard", () => {
				expect(Reflect.getMetadata(GUARDS_METADATA, controller)).toEqual([
					DocumentRevisionsFlagGuard,
					QlegalSessionGuard,
					RoleGuard,
				])
			})

			for (const method of methods) {
				it(`${method}: @Roles is exactly super_admin on the class and the handler`, () => {
					const handler = (controller.prototype as Record<string, unknown>)[method] as object
					expect(Reflect.getMetadata(ROLES_KEY, controller)).toEqual(["super_admin"])
					expect(Reflect.getMetadata(ROLES_KEY, handler)).toEqual(["super_admin"])
				})

				for (const role of DENIED_ROLES) {
					it(`${method}: 403 for ${role}`, async () => {
						await expect(
							guard.canActivate(context(controller, method, role))
						).rejects.toBeInstanceOf(ForbiddenException)
					})
				}

				it(`${method}: 401 when signed out, and RoleGuard still refuses`, async () => {
					const session = new QlegalSessionGuard(new Reflector())
					expect(() => session.canActivate(anonymousContext(controller, method))).toThrow(
						UnauthorizedException
					)
					await expect(
						guard.canActivate(anonymousContext(controller, method))
					).rejects.toBeInstanceOf(ForbiddenException)
				})

				it(`${method}: allowed for super_admin`, async () => {
					await expect(guard.canActivate(context(controller, method, "super_admin"))).resolves.toBe(
						true
					)
				})
			}
		})
	}

	it("denials are audited", async () => {
		await expect(
			guard.canActivate(context(NotarizedRevisionsController, "publish", "maxwell"))
		).rejects.toBeInstanceOf(ForbiddenException)
		expect(dbInsert).toHaveBeenCalled()
	})

	it("404 for everyone while QSIGN_DOCUMENT_REVISIONS_ENABLED is off", () => {
		const flag = new DocumentRevisionsFlagGuard()
		expect(flag.canActivate()).toBe(true)
		flagOn = false
		expect(() => flag.canActivate()).toThrow(NotFoundException)
	})

	it("never writes signing field rows (locked ink): no insert/update of signingDocumentFields", () => {
		const files: string[] = []
		const walk = (dir: string) => {
			for (const name of readdirSync(dir)) {
				const path = join(dir, name)
				if (statSync(path).isDirectory()) walk(path)
				else if (name.endsWith(".ts") && !name.endsWith(".spec.ts")) files.push(path)
			}
		}
		walk(__dirname)
		expect(files.length).toBeGreaterThan(5)
		for (const file of files) {
			const source = readFileSync(file, "utf8")
			expect(source).not.toMatch(/\.(insert|update|delete)\(\s*signingDocumentFields\b/)
			expect(source.toLowerCase()).not.toContain('"maxwell"')
		}
	})
})
