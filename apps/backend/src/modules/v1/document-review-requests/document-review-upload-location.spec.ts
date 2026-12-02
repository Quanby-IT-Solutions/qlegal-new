import { readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"

import { env } from "@/config/env.config"

import { assertProfileKycVerified } from "../auth-profile/lib/assert-profile-kyc-verified"
import { assertNotarizeModuleEnabled } from "../platform-modules/lib/notarize-module"
import { DocumentReviewRequestsService } from "./document-review-requests.service"

/** Every non-spec `.ts` file under `dir`, recursively (what `grep -rl --include=*.ts --exclude=*.spec.ts` read). */
function sourceFilesUnder(dir: string): string[] {
	return readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
		const path = join(dir, entry.name)
		if (entry.isDirectory()) return sourceFilesUnder(path)
		return entry.name.endsWith(".ts") && !entry.name.endsWith(".spec.ts") ? [path] : []
	})
}

/** Thrown by the stubbed KYC check: reaching it means `create` got past the location guard. */
class PastGuard extends Error {}

const state: { selectResults: unknown[][]; selects: number } = { selectResults: [], selects: 0 }
const order: string[] = []

jest.mock("@/config/env.config", () => {
	const exports = {
		__esModule: true,
		env: {
			NODE_ENV: "test",
			SESSION_UPLOAD_LOCATION_ENFORCEMENT_ENABLED: undefined as string | undefined,
			SESSION_UPLOAD_LOCATION_TOKEN_TTL_MIN: 30,
		},
	}
	return new Proxy(exports, {
		get: (target, key) => (key in target ? target[key as keyof typeof target] : jest.fn(() => "")),
	})
})

jest.mock("@/common/database/database.client", () => ({
	db: {
		select: jest.fn(() => {
			state.selects += 1
			const node: Record<string, unknown> = {}
			node.from = jest.fn(() => node)
			node.where = jest.fn(() => node)
			node.orderBy = jest.fn(() => node)
			node.limit = jest.fn(async () => state.selectResults.shift() ?? [])
			return node
		}),
		insert: jest.fn(() => {
			throw new Error("db.insert must not run before the location guard passes")
		}),
		update: jest.fn(() => {
			throw new Error("db.update must not run before the location guard passes")
		}),
	},
}))
jest.mock("../platform-modules/lib/notarize-module", () => ({
	assertNotarizeModuleEnabled: jest.fn(async () => {
		order.push("notarize-module")
	}),
}))
jest.mock("../auth-profile/lib/assert-profile-kyc-verified", () => ({
	assertProfileKycVerified: jest.fn(async () => {
		order.push("past-guard")
		throw new PastGuard("past guard")
	}),
}))

const mutableEnv = env as unknown as Record<string, unknown>

const ctx = { userId: "client-1", role: "client", activeContext: "personal" } as never

function input(overrides: Record<string, unknown> = {}) {
	return {
		title: "Affidavit",
		appointmentPurpose: "notarization",
		documents: [],
		...overrides,
	} as never
}

function service() {
	const instance = Object.create(
		DocumentReviewRequestsService.prototype
	) as DocumentReviewRequestsService
	;(instance as unknown as Record<string, unknown>).getOne = jest.fn(
		async (_c: unknown, id: string) => ({ id })
	)
	return instance
}

async function failure(promise: Promise<unknown>): Promise<unknown> {
	try {
		await promise
	} catch (error) {
		return error
	}
	throw new Error("expected create to reject")
}

describe("DocumentReviewRequestsService.create upload location enforcement", () => {
	beforeEach(() => {
		jest.clearAllMocks()
		state.selectResults = []
		state.selects = 0
		order.length = 0
		mutableEnv.SESSION_UPLOAD_LOCATION_ENFORCEMENT_ENABLED = "true"
	})

	it("rejects a notarization with no record, before any other lookup or write (AC-30, AC-60)", async () => {
		const error = await failure(service().create(ctx, input()))
		expect(error).toMatchObject({
			code: "FORBIDDEN",
			message: "Please verify your location again to submit this request.",
			data: { code: "UPLOAD_LOCATION_VERIFICATION_REQUIRED" },
		})
		// The only DB read is the guard's own lookup; nothing after it ran.
		expect(state.selects).toBe(1)
		expect(assertProfileKycVerified).not.toHaveBeenCalled()
	})

	it("treats a missing purpose as notarization", async () => {
		const error = await failure(service().create(ctx, input({ appointmentPurpose: undefined })))
		expect(error).toMatchObject({ data: { code: "UPLOAD_LOCATION_VERIFICATION_REQUIRED" } })
	})

	it("runs after the notarize module check and before the rest of create", async () => {
		state.selectResults = [[{ id: "evt-1" }]]
		const error = await failure(service().create(ctx, input()))
		expect(error).toBeInstanceOf(PastGuard)
		expect(order).toEqual(["notarize-module", "past-guard"])
		expect(assertNotarizeModuleEnabled).toHaveBeenCalledTimes(1)
	})

	it("passes with an allowed record and proceeds as before (AC-35)", async () => {
		state.selectResults = [[{ id: "evt-1" }]]
		expect(await failure(service().create(ctx, input()))).toBeInstanceOf(PastGuard)
	})

	it("never checks a consultation, with no bypass and no record (AC-31, AC-56)", async () => {
		const error = await failure(
			service().create(ctx, input({ appointmentPurpose: "consultation" }))
		)
		expect(error).toBeInstanceOf(PastGuard)
		expect(state.selects).toBe(0)
	})

	it("returns a DMS replay before the guard: a replay is never blocked or re-checked (AC-41)", async () => {
		const batch = "7b9d8f0e-1c2a-4d3b-8e4f-5a6b7c8d9e0f"
		const submitted = input({ dmsBatchId: batch })
		const { dmsSubmissionHash } = await import("./lib/dms-submission-hash")
		state.selectResults = [[{ id: "rev-9", dmsSubmissionHash: dmsSubmissionHash(submitted) }]]
		const result = await service().create(ctx, submitted)
		expect(result).toEqual({ id: "rev-9" })
		expect(state.selects).toBe(1) // the replay lookup only; the guard did not run
		expect(assertNotarizeModuleEnabled).not.toHaveBeenCalled()
	})

	it("still checks the first call of a new dmsBatchId", async () => {
		const error = await failure(
			service().create(ctx, input({ dmsBatchId: "7b9d8f0e-1c2a-4d3b-8e4f-5a6b7c8d9e0f" }))
		)
		expect(error).toMatchObject({ data: { code: "UPLOAD_LOCATION_VERIFICATION_REQUIRED" } })
	})

	describe("the one bypass", () => {
		it("skips the guard only for the exact boolean true", async () => {
			expect(
				await failure(service().create(ctx, input(), { skipUploadLocationCheck: true }))
			).toBeInstanceOf(PastGuard)
			expect(state.selects).toBe(0)
		})

		it("a valid RMS bypass with a consultation purpose is simply past the guard (no check applies)", async () => {
			const options = { skipUploadLocationCheck: true, rmsHandoffId: "handoff-1" }
			const error = await failure(
				service().create(ctx, input({ appointmentPurpose: "consultation" }), options)
			)
			expect(error).toBeInstanceOf(PastGuard)
			expect(state.selects).toBe(0)
		})

		it("an rmsHandoffId alone never skips the guard", async () => {
			const error = await failure(service().create(ctx, input(), { rmsHandoffId: "handoff-1" }))
			expect(error).toMatchObject({ data: { code: "UPLOAD_LOCATION_VERIFICATION_REQUIRED" } })
		})

		it.each([
			[undefined],
			[{}],
			[{ skipUploadLocationCheck: false }],
			[{ skipUploadLocationCheck: "true" }],
			[{ skipUploadLocationCheck: 1 }],
		])(
			"enforces by default for options %p (enterprise intake passes none) (AC-60)",
			async options => {
				const error = await failure(service().create(ctx, input(), options as never))
				expect(error).toMatchObject({ data: { code: "UPLOAD_LOCATION_VERIFICATION_REQUIRED" } })
			}
		)
	})

	describe("flag off (default)", () => {
		it.each([undefined, "false"])("does nothing when the flag is %p (AC-46)", async value => {
			mutableEnv.SESSION_UPLOAD_LOCATION_ENFORCEMENT_ENABLED = value
			expect(await failure(service().create(ctx, input()))).toBeInstanceOf(PastGuard)
			expect(state.selects).toBe(0)
		})
	})
})

describe("upload location bypass wiring (source contract)", () => {
	const modules = join(__dirname, "..")
	// Normalize line endings so the source contract reads the same on Windows checkouts.
	const read = (path: string) => readFileSync(join(modules, path), "utf8").replace(/\r\n/g, "\n")

	it("the oRPC handler derives the bypass only from req.partnerDelegation or the server-validated RMS token (AC-58, AC-59)", () => {
		const source = read("document-review-requests/document-review-requests.controller.ts")
		const matches = source.match(/skipUploadLocationCheck\b[^\n]*/g) ?? []
		expect(matches).toEqual([
			"skipUploadLocationCheck: Boolean(req.partnerDelegation) || rmsBypass !== null,",
		])
		const assignment = source.slice(
			source.indexOf("const rmsBypass ="),
			source.indexOf("return this.service.create(qlegal, input, {")
		)
		expect(assignment.replace(/\s+/g, " ")).toContain(
			"const rmsBypass = req.partnerDelegation ? null : await resolveRmsHandoffUploadBypass({ userId: qlegal.userId, token: input.rmsHandoffToken, fileObjectIds: input.documents.map(doc => doc.fileObjectId), })"
		)
		expect(source).toContain("rmsHandoffId: rmsBypass?.handoffId,")
		const handler = source.slice(source.indexOf("v1.documentReviewRequest.create)"))
		const body = handler.slice(
			0,
			handler.indexOf("@Implement(v1.documentReviewRequest.listEnpClients)")
		)
		expect(body).not.toMatch(/headers\[(?!"idempotency-key")/)
		expect(body).not.toMatch(/input\.skip|dmsBatchId[^\n]*skip/)
	})

	it("the DMS handoff submit sets the bypass in server code (decided: handoff skips the check)", () => {
		const source = read("partner/partner-documents.service.ts")
		expect(source).toContain("this.reviews.create(ctx, input, { skipUploadLocationCheck: true })")
		// The handoff input is built from stored row data, never from the caller's request.
		const from = source.indexOf("private async submitHandoffLocked")
		const submit = source.slice(from, source.indexOf("private async copyStagedFileToUser"))
		expect(submit).toContain("const input: CreateDocumentReviewRequest = {")
		expect(submit).not.toMatch(/req\.|headers/)
	})

	it("is set in no other non-spec source file", () => {
		// Walk the source tree with Node instead of grep (not available on Windows).
		const out = sourceFilesUnder(join(modules, ".."))
			.filter(file => /skipUploadLocationCheck/.test(readFileSync(file, "utf8")))
			.map(file => file.replace(/\\/g, "/"))
			.map(file => file.slice(file.indexOf("/modules/")))
			.sort()
		expect(out).toEqual([
			"/modules/v1/document-review-requests/document-review-requests.controller.ts",
			"/modules/v1/document-review-requests/document-review-requests.service.ts",
			"/modules/v1/partner/partner-documents.service.ts",
		])
	})

	it("enterprise intake passes no bypass and ENP/secretary paths never call the guard (AC-43, AC-60)", () => {
		const intake = read("enterprise-intake/enterprise-intake.service.ts")
		expect(intake).not.toContain("skipUploadLocationCheck")
		const service = read("document-review-requests/document-review-requests.service.ts")
		expect(service).not.toMatch(/this\.create\(/)
		for (const method of ["async createByEnpWithQuote(", "async createOnBehalfOfClient("]) {
			const file =
				method === "async createOnBehalfOfClient("
					? read("document-review-requests/document-review-requests.service.ts")
					: service
			const start = file.indexOf(method)
			if (start < 0) continue
			const next = file.indexOf("\n\tasync ", start + method.length)
			expect(file.slice(start, next < 0 ? undefined : next)).not.toContain(
				"assertUploadLocationVerified"
			)
		}
		expect(service.match(/assertUploadLocationVerified\(/g)?.length).toBe(1)
	})
})
