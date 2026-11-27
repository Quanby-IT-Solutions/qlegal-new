/**
 * T-015 Guard L3: invalid draft input answers 400 (BAD_REQUEST) before the backdrop PDF is
 * composed, never a 500 from inside the composer.
 */

import "@/test-support/signing-spec-env"

import { ORPCError } from "@orpc/server"

import { NotarizedRevisionsService } from "./notarized-revisions.service"

const ACTOR = { userId: "super-1", role: "super_admin" }

function setup() {
	const svc = new NotarizedRevisionsService(
		{} as never,
		{} as never,
		{} as never,
		{} as never,
		null
	)
	const ctx = {
		revision: { id: "rev-1", revisionNumber: 1, draftVersion: 1 },
		base: {
			access: { id: "access-1" },
			snapshot: { input: { affiants: [{ fullName: "Pedro" }] } },
		},
		sources: {},
	}
	jest.spyOn(svc as never, "draftContext" as never).mockResolvedValue(ctx as never)
	const backdrop = jest
		.spyOn(svc as never, "backdropFor" as never)
		.mockRejectedValue(new Error("composer should not run") as never)
	const renderable = jest
		.spyOn(svc as never, "assertRenderable" as never)
		.mockImplementation((() => undefined) as never)
	return { svc, backdrop, renderable }
}

async function status(promise: Promise<unknown>): Promise<string | undefined> {
	try {
		await promise
	} catch (error) {
		if (error instanceof ORPCError) return error.code
		throw error
	}
	return undefined
}

describe("T-015 saveDraft input validation (Guard L3)", () => {
	it("a schema-invalid override is a 400, before the backdrop", async () => {
		const { svc, backdrop } = setup()
		const input = {
			revisionId: "rev-1",
			draftVersion: 1,
			overrides: { affiants: [], sealCards: { "0": { x: 1, y: 1 } }, textOverlays: [] },
		}
		expect(await status(svc.saveDraft(input as never, ACTOR))).toBe("BAD_REQUEST")
		expect(backdrop).not.toHaveBeenCalled()
	})

	it("a signer row that does not exist is a 400, before the backdrop", async () => {
		const { svc, backdrop } = setup()
		const input = {
			revisionId: "rev-1",
			draftVersion: 1,
			overrides: { affiants: [{ index: 4, fullName: "Nobody" }], sealCards: {}, textOverlays: [] },
		}
		expect(await status(svc.saveDraft(input as never, ACTOR))).toBe("BAD_REQUEST")
		expect(backdrop).not.toHaveBeenCalled()
	})

	it("an unrenderable certificate (e.g. emptied name) is a 400, before the backdrop", async () => {
		const { svc, backdrop, renderable } = setup()
		renderable.mockImplementation((() => {
			throw new ORPCError("BAD_REQUEST", {
				message: "A signer's name can't be empty on the certificate.",
			})
		}) as never)
		const input = {
			revisionId: "rev-1",
			draftVersion: 1,
			overrides: { affiants: [{ index: 0, fullName: " " }], sealCards: {}, textOverlays: [] },
		}
		expect(await status(svc.saveDraft(input as never, ACTOR))).toBe("BAD_REQUEST")
		expect(backdrop).not.toHaveBeenCalled()
	})
})
