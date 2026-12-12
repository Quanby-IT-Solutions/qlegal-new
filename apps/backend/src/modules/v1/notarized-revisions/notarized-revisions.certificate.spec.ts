/**
 * T-015b certificate details through the service: locked keys (every ENB number), act rules,
 * confirm ticks and the publish gates answer typed errors before anything is composed.
 */

import "@/test-support/signing-spec-env"

import { ORPCError } from "@orpc/server"

import { BASE, RECORDS } from "./lib/certificate-test-fixture"
import { NotarizedRevisionsService } from "./notarized-revisions.service"

const ACTOR = { userId: "super-1", role: "super_admin" }

function setup(input = BASE, overrides: unknown = undefined) {
	const svc = new NotarizedRevisionsService(
		{} as never,
		{} as never,
		{} as never,
		{} as never,
		null
	)
	const ctx = {
		revision: { id: "rev-1", revisionNumber: 1, draftVersion: 1, overrides },
		base: {
			access: { id: "access-1", verificationCode: "AAAABBBB" },
			project: { enpUserId: "enp-1" },
			snapshot: { input, layoutVersion: 11 },
		},
		sources: {},
		voided: false,
		records: RECORDS,
		original: input,
		liveNrid: null,
	}
	jest.spyOn(svc as never, "draftContext" as never).mockResolvedValue(ctx as never)
	const backdrop = jest
		.spyOn(svc as never, "backdropFor" as never)
		.mockRejectedValue(new Error("composer should not run") as never)
	return { svc, backdrop }
}

function draft(fields: Record<string, string>, extra: Record<string, unknown> = {}) {
	return {
		affiants: [],
		sealCards: {},
		textOverlays: [],
		certificate: { v: 1, baseActType: BASE.actType, fields, acknowledged: [], ...extra },
	}
}

async function failure(promise: Promise<unknown>) {
	try {
		await promise
	} catch (error) {
		if (error instanceof ORPCError) {
			const data = (error.data ?? {}) as { code?: string; fieldKey?: string }
			return { status: error.code, code: data.code, fieldKey: data.fieldKey }
		}
		throw error
	}
	return undefined
}

const publishInput = { revisionId: "rev-1", draftVersion: 1, expectedBaseAccessId: "access-1" }

describe("T-015b saveDraft and publish: ENB numbers are locked", () => {
	for (const key of ["enb.docNo", "enb.pageNo", "enb.book", "enb.series"]) {
		it(`${key} answers FIELD_LOCKED on save, before the backdrop`, async () => {
			const { svc, backdrop } = setup()
			const input = { revisionId: "rev-1", draftVersion: 1, overrides: draft({ [key]: "99" }) }
			expect(await failure(svc.saveDraft(input as never, ACTOR))).toEqual({
				status: "BAD_REQUEST",
				code: "FIELD_LOCKED",
				fieldKey: key,
			})
			expect(backdrop).not.toHaveBeenCalled()
		})

		it(`${key} in a stored draft answers FIELD_LOCKED on publish`, async () => {
			const { svc, backdrop } = setup(BASE, draft({ [key]: "99" }))
			expect(await failure(svc.publish(publishInput as never, ACTOR))).toMatchObject({
				code: "FIELD_LOCKED",
				fieldKey: key,
			})
			expect(backdrop).not.toHaveBeenCalled()
		})
	}

	it("other locked keys (date, QS code) answer FIELD_LOCKED too", async () => {
		const { svc } = setup()
		for (const key of ["locked.date", "locked.qs"]) {
			const input = { revisionId: "rev-1", draftVersion: 1, overrides: draft({ [key]: "x" }) }
			expect(await failure(svc.saveDraft(input as never, ACTOR))).toMatchObject({
				code: "FIELD_LOCKED",
			})
		}
	})
})

describe("T-015b act rules and publish gates", () => {
	it("a Copy Certification can't switch act: ACT_TYPE_NOT_ALLOWED", async () => {
		const ctc = { ...BASE, actType: "COPY_CERTIFICATION" as const }
		const { svc, backdrop } = setup(ctc)
		const overrides = {
			...draft({ actType: "JURAT" }),
			certificate: {
				...draft({ actType: "JURAT" }).certificate,
				baseActType: "COPY_CERTIFICATION",
			},
		}
		const input = { revisionId: "rev-1", draftVersion: 1, overrides }
		expect(await failure(svc.saveDraft(input as never, ACTOR))).toMatchObject({
			status: "BAD_REQUEST",
			code: "ACT_TYPE_NOT_ALLOWED",
			fieldKey: "actType",
		})
		expect(backdrop).not.toHaveBeenCalled()
	})

	it("switching to an act outside the four answers ACT_TYPE_NOT_ALLOWED", async () => {
		const { svc } = setup()
		const input = {
			revisionId: "rev-1",
			draftVersion: 1,
			overrides: draft({ actType: "COPY_CERTIFICATION" }),
		}
		expect(await failure(svc.saveDraft(input as never, ACTOR))).toMatchObject({
			code: "ACT_TYPE_NOT_ALLOWED",
		})
	})

	it("an unconfirmed record-backed change refuses publish with ACK_REQUIRED (409)", async () => {
		const { svc, backdrop } = setup(BASE, draft({ actType: "JURAT" }))
		expect(await failure(svc.publish(publishInput as never, ACTOR))).toEqual({
			status: "CONFLICT",
			code: "ACK_REQUIRED",
			fieldKey: "actType",
		})
		expect(backdrop).not.toHaveBeenCalled()
	})

	it("a confirmed act switch passes the gate and reaches the composer", async () => {
		const { svc, backdrop } = setup(
			BASE,
			draft({ actType: "JURAT" }, { acknowledged: ["actType"] })
		)
		await expect(svc.publish(publishInput as never, ACTOR)).rejects.toThrow(
			"composer should not run"
		)
		expect(backdrop).toHaveBeenCalled()
	})

	it("an unrenderable act switch refuses publish with CERTIFICATE_UNRENDERABLE (422)", async () => {
		const { svc, backdrop } = setup(
			BASE,
			draft({ actType: "JURAT" }, { acknowledged: ["actType"] })
		)
		backdrop.mockResolvedValue({
			pages: [],
			backdrop: new Uint8Array(),
			unrenderable: { fieldKey: "actType", message: "The Jurat certificate doesn't fit." },
		} as never)
		expect(await failure(svc.publish(publishInput as never, ACTOR))).toEqual({
			status: "UNPROCESSABLE_CONTENT",
			code: "CERTIFICATE_UNRENDERABLE",
			fieldKey: "actType",
		})
	})
})

describe("T-015b kept custom wording on an act switch", () => {
	const wording = "Sworn before me on {{date}} by the person named below, who is known to me."
	const kept = { "actType": "JURAT", "clause.text": wording }

	it("save keeps it as a CLAUSE_ACT_MISMATCH warning, publish refuses it", async () => {
		const { svc, backdrop } = setup(
			BASE,
			draft(kept, { acknowledged: ["actType", "clause.text"], clauseForAct: "ACKNOWLEDGMENT" })
		)
		expect(await failure(svc.publish(publishInput as never, ACTOR))).toMatchObject({
			status: "BAD_REQUEST",
			code: "CLAUSE_ACT_MISMATCH",
			fieldKey: "clause.text",
		})
		expect(backdrop).not.toHaveBeenCalled()

		const warnings = await (
			svc as unknown as {
				certificateWarnings: (
					c: unknown,
					o: unknown,
					u: unknown
				) => Promise<Array<{ code: string }>>
			}
		).certificateWarnings(
			{ base: { snapshot: { input: BASE, layoutVersion: 11 } }, sources: {}, records: RECORDS },
			draft(kept, { clauseForAct: "ACKNOWLEDGMENT" }),
			undefined
		)
		expect(warnings.map(warning => warning.code)).toContain("CLAUSE_ACT_MISMATCH")
	})
})
