/**
 * T-009 reviewer LOW 3: `appointment.getExternalQuotePaymentProofUrl` refuses a client a signed URL
 * for a staff-owned proof (L-d). The web never uses that URL: the proof dialog and the charges
 * export stream `GET /files/quote-payment-proof/:appointmentId/content`
 * (`fetchQuotePaymentProof`). That stream is authorised by the appointment (client, ENP, or the
 * ENP's secretary), not by who uploaded the file, and returns only bytes and a content type, so
 * the owning client still sees a staff-uploaded proof and no storage key reaches them.
 */
import { randomBytes } from "node:crypto"
import { Readable } from "node:stream"

jest.setTimeout(240_000)

const rows = { queue: [] as unknown[][] }
jest.mock("@/common/database/database.client", () => {
	const chain = (): Record<string, unknown> => {
		const next = () => Promise.resolve(rows.queue.shift() ?? [])
		const c: Record<string, unknown> = {}
		for (const m of ["from", "where", "orderBy", "innerJoin"]) c[m] = () => c
		c.limit = next
		return c
	}
	return { db: { select: jest.fn(() => chain()) } }
})
jest.mock("@/modules/v1/secretary/lib/secretary-can-act-for-enp", () => ({
	secretaryCanActForEnp: jest.fn().mockResolvedValue(false),
}))

describe("quote payment proof content stream (T-009 LOW 3)", () => {
	let service: {
		openQuotePaymentProofStream: (a: {
			userId: string
			appointmentId: string
		}) => Promise<Record<string, unknown>>
	}
	const openReadStream = jest.fn(async () => ({
		stream: Readable.from(["proof"]),
		contentType: "application/octet-stream",
		contentLength: 5,
	}))

	beforeAll(async () => {
		process.env.DATABASE_URL ??= "postgres://postgres:@localhost:5432/unused_t009_test"
		process.env.CORS_ORIGINS ??= "http://localhost"
		process.env.BETTER_AUTH_TRUSTED_ORIGINS ??= "http://localhost"
		process.env.BETTER_AUTH_SECRET ??= randomBytes(24).toString("hex")
		const { FilesService } = await import("./files.service")
		const noop = new Proxy({}, { get: () => () => undefined })
		service = new (FilesService as unknown as new (...a: unknown[]) => typeof service)(
			{ openReadStream },
			noop,
			noop
		)
	})

	function queueStaffUploadedProof() {
		rows.queue = [
			[{ clientUserId: "client-1", enpUserId: "enp-1" }],
			[{ id: "intent-1", metadata: { proofFileObjectId: "proof-1" } }],
			[
				{
					id: "proof-1",
					ownerUserId: "accounting-staff-1",
					bucket: "qlegal-documents",
					s3Key: "QuanbyLegal/Staff Org/Staff Person/proof.png",
					mime: "image/png",
				},
			],
		]
	}

	it.each(["client-1", "enp-1"])(
		"streams a staff-uploaded proof to the appointment's %s, bytes and type only",
		async userId => {
			queueStaffUploadedProof()
			const opened = await service.openQuotePaymentProofStream({ userId, appointmentId: "apt-1" })
			expect(opened.contentType).toBe("image/png")
			expect(Object.keys(opened).sort()).toEqual(["contentLength", "contentType", "stream"])
			expect(JSON.stringify({ ...opened, stream: null })).not.toContain("Staff")
		}
	)

	it("still refuses someone outside the appointment", async () => {
		queueStaffUploadedProof()
		await expect(
			service.openQuotePaymentProofStream({ userId: "stranger", appointmentId: "apt-1" })
		).rejects.toMatchObject({ status: 404 })
	})
})
