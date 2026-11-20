import {
	encryptEnvelopeString,
	isEnvelopeEncrypted,
} from "@/common/security/envelope-encryption"

import {
	QsignSavedSignatureService,
	SAVED_SIGNATURE_KEY_MISSING_MESSAGE,
} from "./qsign-saved-signature.service"

const KEY = "a".repeat(64)

jest.mock("@orpc/server", () => ({
	ORPCError: class ORPCError extends Error {
		constructor(
			readonly code: string,
			options: { message?: string } = {}
		) {
			super(options.message)
		}
	},
}))

jest.mock("@repo/db/schema", () => {
	const table = new Proxy({}, { get: (_target, property) => String(property) })
	return { userSavedSignatures: table }
})

jest.mock("@/common/database/database.client", () => ({
	db: { select: jest.fn(), insert: jest.fn(), delete: jest.fn() },
}))

jest.mock("@/config/env.config", () => ({
	env: { DATA_ENCRYPTION_KEY: "a".repeat(64) },
}))

describe("QsignSavedSignatureService", () => {
	const userId = "user-1"
	let service: QsignSavedSignatureService
	let db: { select: jest.Mock; insert: jest.Mock; delete: jest.Mock }
	let env: { DATA_ENCRYPTION_KEY?: string }

	beforeEach(() => {
		service = new QsignSavedSignatureService()
		;({ db } = jest.requireMock("@/common/database/database.client"))
		;({ env } = jest.requireMock("@/config/env.config"))
		env.DATA_ENCRYPTION_KEY = KEY
		db.select.mockReset()
		db.insert.mockReset()
		db.delete.mockReset()
	})

	function queueSelect(rows: unknown[]) {
		db.select.mockReturnValue({
			from: jest.fn().mockReturnValue({
				where: jest.fn().mockResolvedValue(rows),
			}),
		})
	}

	it("returns empty marks when nothing is saved", async () => {
		queueSelect([])
		await expect(service.getSavedSignatures(userId)).resolves.toEqual({
			signature: null,
			initials: null,
		})
	})

	it("decrypts a saved drawn signature and typed initials for the owner", async () => {
		const image = "data:image/png;base64,aGVsbG8="
		const updatedAt = new Date("2026-11-20T02:00:00.000Z")
		queueSelect([
			{
				kind: "signature",
				signatureType: "drawn",
				valueCiphertext: encryptEnvelopeString(image, KEY),
				updatedAt,
			},
			{
				kind: "initials",
				signatureType: "typed",
				valueCiphertext: encryptEnvelopeString("ER", KEY),
				updatedAt,
			},
		])
		await expect(service.getSavedSignatures(userId)).resolves.toEqual({
			signature: {
				kind: "signature",
				signatureType: "drawn",
				value: image,
				updatedAt: updatedAt.toISOString(),
			},
			initials: {
				kind: "initials",
				signatureType: "typed",
				value: "ER",
				updatedAt: updatedAt.toISOString(),
			},
		})
	})

	it("saves a typed signature as ciphertext, never plaintext", async () => {
		const values = jest.fn().mockReturnValue({
			onConflictDoUpdate: jest.fn().mockResolvedValue(undefined),
		})
		db.insert.mockReturnValue({ values })

		const saved = await service.saveSavedSignature(userId, {
			kind: "signature",
			signatureType: "typed",
			value: "Elena Reyes",
		})
		expect(saved).toMatchObject({
			kind: "signature",
			signatureType: "typed",
			value: "Elena Reyes",
		})
		const row = values.mock.calls[0][0]
		expect(row.userId).toBe(userId)
		expect(row.signatureType).toBe("typed")
		expect(isEnvelopeEncrypted(row.valueCiphertext)).toBe(true)
		expect(row.valueCiphertext).not.toContain("Elena Reyes")
	})

	it("refuses to save when the encryption key is missing", async () => {
		env.DATA_ENCRYPTION_KEY = undefined
		await expect(
			service.saveSavedSignature(userId, {
				kind: "signature",
				signatureType: "typed",
				value: "Elena Reyes",
			})
		).rejects.toMatchObject({
			code: "PRECONDITION_FAILED",
			message: SAVED_SIGNATURE_KEY_MISSING_MESSAGE,
		})
		expect(db.insert).not.toHaveBeenCalled()
	})

	it("rejects an empty typed mark", async () => {
		await expect(
			service.saveSavedSignature(userId, {
				kind: "signature",
				signatureType: "typed",
				value: "   ",
			})
		).rejects.toMatchObject({ code: "BAD_REQUEST" })
		expect(db.insert).not.toHaveBeenCalled()
	})

	it("deletes one kind or both", async () => {
		const returningOne = jest.fn().mockResolvedValue([{ kind: "signature" }])
		db.delete.mockReturnValue({ where: jest.fn().mockReturnValue({ returning: returningOne }) })
		await expect(service.deleteSavedSignature(userId, { kind: "signature" })).resolves.toEqual({
			deleted: 1,
		})

		const returningBoth = jest
			.fn()
			.mockResolvedValue([{ kind: "signature" }, { kind: "initials" }])
		db.delete.mockReturnValue({ where: jest.fn().mockReturnValue({ returning: returningBoth }) })
		await expect(service.deleteSavedSignature(userId, {})).resolves.toEqual({ deleted: 2 })
	})
})
