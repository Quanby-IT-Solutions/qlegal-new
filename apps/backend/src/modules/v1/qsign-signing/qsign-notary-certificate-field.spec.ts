import { Logger } from "@nestjs/common"
import { ORPCError } from "@orpc/server"
import { PgDialect } from "drizzle-orm/pg-core"

import {
	CERTIFICATE_REFERENCE_LAYOUT_VERSION,
	CERTIFICATE_RULE_I_LAYOUT_VERSION,
	CERTIFICATE_V11,
	CERTIFICATE_V11_MARGIN,
	certificateLayout,
} from "@repo/notarial-pdf"

import {
	certificateLayoutVersionForNotaryField,
	FIELD_NEAREST_BOUND_PT,
	NOTARY_CERTIFICATE_FIELD_LABEL,
	notaryCertificateFieldGeometry,
	notaryCertificateFieldLabel,
	readNotaryCertificateField,
	resolveNotaryCertificateField,
} from "./qsign-notary-certificate-field"

const CLAUSES = [
	"JURAT",
	"ACKNOWLEDGMENT",
	"ACKNOWLEDGMENT_LAND",
	"OATH_AFFIRMATION",
	"SIGNATURE_WITNESSING",
	"COPY_CERTIFICATION",
] as const
const COUNTS = [1, 2, 3, 4, 5, 6]
const VERSIONS = [9, 10, 11]
const TOL = 0.6

describe("certificateLayoutVersionForNotaryField", () => {
	it("gives a NEW document of any act v11", () => {
		for (const clause of CLAUSES) {
			for (const count of COUNTS) {
				expect(certificateLayoutVersionForNotaryField(null, count, clause)).toBe(
					CERTIFICATE_REFERENCE_LAYOUT_VERSION
				)
			}
		}
	})

	it("pins an in-flight document of any act to the version its stored field was placed on", () => {
		const wrong: string[] = []
		for (const clause of CLAUSES) {
			for (const count of COUNTS) {
				for (const version of VERSIONS) {
					const field = notaryCertificateFieldGeometry(certificateLayout(version, count, clause))
					const got = certificateLayoutVersionForNotaryField(field, count, clause)
					if (got !== version)
						wrong.push(`${clause} x${count} placed on v${version} read as v${got}`)
				}
			}
		}
		expect(wrong).toEqual([])
	})

	describe("tolerance", () => {
		const slot = (version: number, count = 2, clause: (typeof CLAUSES)[number] = "JURAT") =>
			notaryCertificateFieldGeometry(certificateLayout(version, count, clause))

		it("is inclusive: a field exactly 0.6 pt off an edge still matches, float noise included", () => {
			const warn = jest.spyOn(Logger.prototype, "warn").mockImplementation()
			for (const version of VERSIONS) {
				const base = slot(version)
				// 0.1 + 0.2 style noise: the sum is a hair over 0.6 in doubles.
				const noisy = { ...base, x: base.x + 0.1 + 0.2 + 0.3 }
				expect(Math.abs(noisy.x - base.x)).toBeGreaterThan(0.6)
				expect(certificateLayoutVersionForNotaryField(noisy, 2, "JURAT")).toBe(version)
				const exact = {
					...base,
					y: base.y - 0.6,
					width: base.width + 0.6,
					height: base.height - 0.6,
				}
				expect(certificateLayoutVersionForNotaryField(exact, 2, "JURAT")).toBe(version)
			}
			// Exact matches take the match path: nothing logged.
			expect(warn).not.toHaveBeenCalled()
			warn.mockRestore()
		})

		it("a field a little past 0.6 pt is the nearest-version fallback, and says so", () => {
			const warn = jest.spyOn(Logger.prototype, "warn").mockImplementation()
			const base = slot(10)
			expect(certificateLayoutVersionForNotaryField({ ...base, x: base.x + 0.8 }, 2, "JURAT")).toBe(
				10
			)
			expect(warn).toHaveBeenCalledTimes(1)
			expect(String(warn.mock.calls[0]![0])).toContain("pinning to it")
			warn.mockRestore()
		})
	})

	describe("a stored field that matches no layout never defaults to the newest", () => {
		const slot = (version: number) =>
			notaryCertificateFieldGeometry(certificateLayout(version, 2, "JURAT"))

		it("pins the nearest version within the looser bound", () => {
			const warn = jest.spyOn(Logger.prototype, "warn").mockImplementation()
			for (const version of VERSIONS) {
				const base = slot(version)
				for (const drift of [1, 2, FIELD_NEAREST_BOUND_PT]) {
					const field = { ...base, x: base.x + drift, y: base.y - drift }
					expect(certificateLayoutVersionForNotaryField(field, 2, "JURAT")).toBe(version)
				}
			}
			warn.mockRestore()
		})

		it("fails closed with a CONFLICT error and an error log beyond that bound", () => {
			const error = jest.spyOn(Logger.prototype, "error").mockImplementation()
			const base = slot(10)
			const far = { ...base, x: base.x + FIELD_NEAREST_BOUND_PT + 0.5 }
			let caught: unknown
			try {
				certificateLayoutVersionForNotaryField(far, 2, "JURAT")
			} catch (thrown) {
				caught = thrown
			}
			expect(caught).toBeInstanceOf(ORPCError)
			expect((caught as ORPCError<string, unknown>).code).toBe("CONFLICT")
			expect((caught as Error).message).toContain("does not match any certificate layout")
			expect(error).toHaveBeenCalledTimes(1)
			const logged = String(error.mock.calls[0]![0])
			expect(logged).toContain("refusing to default")
			// Geometry only: numbers and the act, nothing else.
			expect(logged).toMatch(/^Notary certificate field \(x [\d.]+, y [\d.]+, [\d.]+x[\d.]+\)/)
			error.mockRestore()
		})

		it("fails closed for every act when the field is nowhere near a slot", () => {
			const error = jest.spyOn(Logger.prototype, "error").mockImplementation()
			for (const clause of CLAUSES) {
				expect(() =>
					certificateLayoutVersionForNotaryField({ x: 1, y: 2, width: 3, height: 4 }, 2, clause)
				).toThrow(ORPCError)
			}
			error.mockRestore()
		})

		it("only a document with no stored field gets the default", () => {
			for (const clause of CLAUSES) {
				expect(certificateLayoutVersionForNotaryField(null, 2, clause)).toBe(
					CERTIFICATE_REFERENCE_LAYOUT_VERSION
				)
				expect(certificateLayoutVersionForNotaryField(undefined, 2, clause)).toBe(
					CERTIFICATE_REFERENCE_LAYOUT_VERSION
				)
			}
		})
	})

	describe("every act: a near-miss on an in-flight v9 or v10 field never re-seals on v11", () => {
		const EDGES = ["x", "y", "width", "height"] as const

		it("resolves to its own version for any drift inside the looser bound, on any edge, for every act and signer count", () => {
			const warn = jest.spyOn(Logger.prototype, "warn").mockImplementation()
			const wrong: string[] = []
			for (const clause of CLAUSES) {
				for (const count of COUNTS) {
					for (const version of [9, 10]) {
						const slot = notaryCertificateFieldGeometry(certificateLayout(version, count, clause))
						for (const edge of EDGES) {
							for (const drift of [0.7, 1.5, 2.9, -0.7, -1.5, -2.9]) {
								const field = { ...slot, [edge]: slot[edge] + drift }
								const got = certificateLayoutVersionForNotaryField(field, count, clause)
								if (got !== version) {
									wrong.push(
										`${clause} x${count} v${version} ${edge}${drift > 0 ? "+" : ""}${drift} -> v${got}`
									)
								}
							}
						}
					}
				}
			}
			warn.mockRestore()
			expect(wrong).toEqual([])
		})

		it("fails closed (never v11) past the bound, on any edge, for every act and signer count", () => {
			const error = jest.spyOn(Logger.prototype, "error").mockImplementation()
			const escaped: string[] = []
			for (const clause of CLAUSES) {
				for (const count of COUNTS) {
					for (const version of [9, 10]) {
						const slot = notaryCertificateFieldGeometry(certificateLayout(version, count, clause))
						for (const edge of EDGES) {
							for (const drift of [FIELD_NEAREST_BOUND_PT + 0.5, -(FIELD_NEAREST_BOUND_PT + 0.5)]) {
								const field = { ...slot, [edge]: slot[edge] + drift }
								try {
									const got = certificateLayoutVersionForNotaryField(field, count, clause)
									escaped.push(`${clause} x${count} v${version} ${edge}${drift} -> v${got}`)
								} catch (thrown) {
									if (!(thrown instanceof ORPCError)) throw thrown
								}
							}
						}
					}
				}
			}
			error.mockRestore()
			expect(escaped).toEqual([])
		})

		it("a v11 field near-miss still pins v11, so the fix does not push in-flight v11 backwards", () => {
			const warn = jest.spyOn(Logger.prototype, "warn").mockImplementation()
			for (const clause of CLAUSES) {
				for (const count of COUNTS) {
					const slot = notaryCertificateFieldGeometry(certificateLayout(11, count, clause))
					expect(
						certificateLayoutVersionForNotaryField(
							{ ...slot, width: slot.width + 1.5 },
							count,
							clause
						)
					).toBe(11)
				}
			}
			warn.mockRestore()
		})
	})

	describe("several notary certificate rows", () => {
		const box = (x: number) => ({ x, y: 100, width: 90, height: 43.36 })

		it("no row is a new document, one row is itself", () => {
			expect(resolveNotaryCertificateField([])).toBeNull()
			expect(resolveNotaryCertificateField([box(10)])).toEqual(box(10))
		})

		it("rows that agree (within 0.6 pt, inclusive) are one slot: the first, in the order given", () => {
			expect(resolveNotaryCertificateField([box(10), box(10.6), box(10.1 + 0.2 + 0.3)])).toEqual(
				box(10)
			)
		})

		it("rows that conflict fail closed with a CONFLICT error and an error log, naming no secrets", () => {
			const error = jest.spyOn(Logger.prototype, "error").mockImplementation()
			let caught: unknown
			try {
				resolveNotaryCertificateField([box(10), box(10), box(40)])
			} catch (thrown) {
				caught = thrown
			}
			expect(caught).toBeInstanceOf(ORPCError)
			expect((caught as ORPCError<string, unknown>).code).toBe("CONFLICT")
			expect((caught as Error).message).toContain(
				"more than one notary certificate signature field"
			)
			expect(error).toHaveBeenCalledTimes(1)
			expect(String(error.mock.calls[0]![0])).toContain("3 notary certificate fields disagree")
			error.mockRestore()
		})

		it("the conflict stops the layout pin: a conflicting pair never reaches certificateLayoutVersionForNotaryField", () => {
			const error = jest.spyOn(Logger.prototype, "error").mockImplementation()
			const rows = [box(10), box(300)]
			expect(() =>
				certificateLayoutVersionForNotaryField(resolveNotaryCertificateField(rows), 1, "JURAT")
			).toThrow(ORPCError)
			error.mockRestore()
		})
	})

	describe("both field readers order deterministically and share one resolver", () => {
		function fakeExecutor(rows: Array<{ x: number; y: number; width: number; height: number }>) {
			const captured: { orderBy?: unknown[] } = {}
			const chain = {
				from: () => chain,
				where: () => chain,
				orderBy: (...args: unknown[]) => {
					captured.orderBy = args
					return Promise.resolve(rows)
				},
			}
			return { executor: { select: () => chain } as never, captured }
		}

		it("orders by created_at then id, ascending", async () => {
			const { executor, captured } = fakeExecutor([])
			await readNotaryCertificateField(executor, { queryChunks: [] } as never)
			const dialect = new PgDialect()
			const orders = (captured.orderBy ?? []).map(part => dialect.sqlToQuery(part as never).sql)
			expect(orders).toEqual([
				'"signing_document_fields"."created_at" asc',
				'"signing_document_fields"."id" asc',
			])
		})

		it("returns null for none, the slot for agreeing rows, and fails closed for conflicting rows", async () => {
			const none = fakeExecutor([])
			expect(await readNotaryCertificateField(none.executor, {} as never)).toBeNull()
			const agree = fakeExecutor([
				{ x: 5, y: 6, width: 90, height: 43.36 },
				{ x: 5.2, y: 6, width: 90, height: 43.36 },
			])
			expect(await readNotaryCertificateField(agree.executor, {} as never)).toEqual({
				x: 5,
				y: 6,
				width: 90,
				height: 43.36,
			})
			const error = jest.spyOn(Logger.prototype, "error").mockImplementation()
			const conflict = fakeExecutor([
				{ x: 5, y: 6, width: 90, height: 43.36 },
				{ x: 5, y: 6, width: 200, height: 60 },
			])
			await expect(readNotaryCertificateField(conflict.executor, {} as never)).rejects.toThrow(
				ORPCError
			)
			error.mockRestore()
		})
	})

	it("keeps v9, v10 and v11 notary slots apart for every act and signer count (collision analysis)", () => {
		const apart = (a: ReturnType<typeof notaryCertificateFieldGeometry>, b: typeof a) =>
			Math.abs(a.x - b.x) > TOL ||
			Math.abs(a.y - b.y) > TOL ||
			Math.abs(a.width - b.width) > TOL ||
			Math.abs(a.height - b.height) > TOL
		const collisions: string[] = []
		for (const clause of CLAUSES) {
			for (const count of COUNTS) {
				const slot = (version: number) =>
					notaryCertificateFieldGeometry(certificateLayout(version, count, clause))
				const v9 = slot(9)
				const v10 = slot(10)
				const v11 = slot(11)
				if (!apart(v9, v10)) collisions.push(`${clause} x${count}: v9 vs v10`)
				if (!apart(v9, v11)) collisions.push(`${clause} x${count}: v9 vs v11`)
				if (!apart(v10, v11)) collisions.push(`${clause} x${count}: v10 vs v11`)
				// v11's ink slot is the reference's 90 wide (scaled by the land
				// certificate's body scale when the act has a wide empty left margin);
				// v9 and v10 are the wide Rule I slot.
				// Far enough apart that no field within the nearest-version bound of
				// one slot can be within it of another.
				for (const [a, b] of [
					[v9, v10],
					[v9, v11],
					[v10, v11],
				] as const) {
					const gap = Math.max(
						Math.abs(a.x - b.x),
						Math.abs(a.y - b.y),
						Math.abs(a.width - b.width),
						Math.abs(a.height - b.height)
					)
					expect(gap).toBeGreaterThan(2 * FIELD_NEAREST_BOUND_PT)
				}
				const expectedV11Width =
					clause === "ACKNOWLEDGMENT_LAND"
						? CERTIFICATE_V11.card.signatureWidth * CERTIFICATE_V11_MARGIN.scale
						: CERTIFICATE_V11.card.signatureWidth
				expect(v11.width).toBeCloseTo(expectedV11Width, 6)
				expect(v10.width).toBeGreaterThan(150)
			}
		}
		expect(collisions).toEqual([])
		expect(CERTIFICATE_RULE_I_LAYOUT_VERSION).toBe(10)
	})
})

describe("notaryCertificateFieldLabel", () => {
	it("names the notary on the locked certificate slot", () => {
		expect(notaryCertificateFieldLabel("Jane Doe")).toBe("Notary Jane Doe — Certificate")
		expect(notaryCertificateFieldLabel("  Atty. Elena Reyes ")).toBe(
			"Notary Atty. Elena Reyes — Certificate"
		)
	})

	it("falls back to the generic label without a name", () => {
		expect(notaryCertificateFieldLabel(null)).toBe(NOTARY_CERTIFICATE_FIELD_LABEL)
		expect(notaryCertificateFieldLabel("   ")).toBe(NOTARY_CERTIFICATE_FIELD_LABEL)
		expect(notaryCertificateFieldLabel()).toBe(NOTARY_CERTIFICATE_FIELD_LABEL)
	})
})
