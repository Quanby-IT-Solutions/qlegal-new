import { PDFDocument, StandardFonts } from "pdf-lib"

import type { SigningScope } from "@repo/contracts"
import { measurePdfStyle } from "@repo/notarial-pdf/testing"
import type { NotarialRenderInput } from "@repo/qsign-contracts/notarial-render"

import {
	qlegalRowsToNotarialRenderInput,
	type QlegalNotarialRows,
} from "@/common/notarial/qlegal-notarial-render-adapter"
import type { FilesService } from "@/modules/v1/files/files.service"

import type { NotarizedPackageInput } from "./qsign-notarize-package"

/**
 * RON-236: a Certified True Copy's copied pages get a "CERTIFIED TRUE COPY" stamp and the ENP's
 * signature in the unsigned package (inside the signed byte range), and only a CTC asks for it.
 */
jest.mock("@/common/database/database.client", () => ({
	db: {},
	dbPool: { end: async () => undefined },
}))
jest.mock("./qsign-seal-ink", () => ({ loadSealInk: jest.fn(async () => []) }))
jest.mock("./qsign-footer-note", () => ({
	footerNoteAppointmentId: () => null,
	notarizedFooterNoteFor: jest.fn(async () => null),
}))
jest.mock("@/modules/v1/qsign-signing/qsign-ctc-fields", () => ({
	isCtcQuicksignProject: jest.fn(async () => false),
}))
jest.mock("./qsign-notarize-package", () => {
	const actual = jest.requireActual<typeof import("./qsign-notarize-package")>(
		"./qsign-notarize-package"
	)
	return {
		...actual,
		loadNotaryCertificateSignatureInk: jest.fn(async () => null),
		loadNotaryCertificateFieldGeometry: jest.fn(async () => null),
	}
})

jest.setTimeout(120_000)

const TINY_PNG =
	"data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=="
const STAMP = "CERTIFIED TRUE COPY"

function ctcRows(): QlegalNotarialRows {
	return {
		kind: "quicksign",
		enp: {
			userId: "enp-1",
			sealDisplayName: "Elena Cruz Santos",
			firstName: "Elena Maria",
			middleName: "Bautista",
			lastName: "Santos",
			suffix: null,
			rollNo: "88421",
			npnCommissionNo: "NPN-77",
			commissionValidUntil: new Date("2028-12-31T00:00:00.000Z"),
			ptrNo: "PTR-1",
			ptrDate: new Date("2026-01-15T00:00:00.000Z"),
			ptrLocation: "Cebu City",
			ibpNo: "IBP-1",
			ibpDate: "Jan 15, 2026",
			ibpChapter: "Cebu",
			mcleNo: "MCLE-1",
			mcleDate: new Date("2026-01-15T00:00:00.000Z"),
			mcleStatus: "practicing",
			ulasCompliance: "ULAS-1",
			notaryAddress: "1 Host Street, Cebu",
			homeStreet: null,
			barangay: null,
			cityProvince: "Cebu",
			ledgerSignatureImageData: TINY_PNG,
			governmentIdType: null,
			latestHypervergeTxnId: null,
		},
		email: "elena@notario.example",
		act: {
			actNumber: "15",
			actType: "copy_certification",
			title: "Certified True Copy",
			pageNo: "3",
			bookNo: "11",
			entryNumber: "15-003-11-2026",
			executedAt: new Date("2026-11-25T02:00:00.000Z"),
			appointmentId: "appt-1",
		},
		receipt: null,
		affiants: [
			{
				fullName: "N/A",
				competentEvidence: { idType: "N/A", idNumber: "", issuedOn: "", issuedPlace: "N/A" },
			},
		],
		notarizationType: "copy_certification",
		sessionMode: "in_person",
		ipLocation: "Cebu City",
		notarizedAt: new Date("2026-11-25T02:00:00.000Z"),
		verifyOrigin: "https://notario.ph",
	}
}

async function twoPageOriginal(): Promise<Buffer> {
	const pdf = await PDFDocument.create()
	const font = await pdf.embedFont(StandardFonts.Helvetica)
	for (const label of ["Copy page 1", "Copy page 2"]) {
		pdf.addPage([595.28, 841.89]).drawText(label, { x: 72, y: 700, size: 12, font })
	}
	return Buffer.from(await pdf.save())
}

async function pagesWithStamp(bytes: Uint8Array): Promise<number[]> {
	const pages = (await PDFDocument.load(bytes)).getPageCount()
	const found: number[] = []
	for (let index = 0; index < pages; index += 1) {
		const { runs } = await measurePdfStyle(bytes, index)
		if (runs.some(run => run.text.includes(STAMP))) found.push(index + 1)
	}
	return found
}

describe("composeQsignUnsignedPackage ctcCopyStamp (RON-236)", () => {
	async function compose(extra: Partial<NotarizedPackageInput>) {
		const { composeQsignUnsignedPackage } = await import("./qsign-notarize-package")
		const renderInput: NotarialRenderInput = qlegalRowsToNotarialRenderInput(ctcRows())
		return composeQsignUnsignedPackage({
			originalPdf: await twoPageOriginal(),
			signatures: [],
			renderInput,
			verificationCode: "7F3KM9D2BX",
			...extra,
		})
	}

	it("stamps every copied page of a CTC, never the certificate page", async () => {
		const unsigned = await compose({ preframedContentPages: true, ctcCopyStamp: true })
		expect(unsigned.frameSkips).toEqual([])
		expect(await pagesWithStamp(unsigned.bytes)).toEqual([1, 2])
	})

	it("adds no stamp without the option", async () => {
		const unsigned = await compose({ preframedContentPages: true })
		expect(await pagesWithStamp(unsigned.bytes)).toEqual([])
	})
})

describe("the seal asks for the CTC stamp only for a Certified True Copy (RON-236)", () => {
	const SCOPE: SigningScope = { kind: "quicksign", quicksignProjectId: "project-1" }
	let captured: NotarizedPackageInput[] = []

	async function sealCompose(ctc: boolean): Promise<NotarizedPackageInput> {
		process.env.DATABASE_URL ??= "postgres://qtest:qtest-local-only@127.0.0.1:54399/qlegal_qua631"
		process.env.CORS_ORIGINS ??= "http://localhost:3001"
		process.env.BETTER_AUTH_SECRET ??= "ron236-test-secret"
		process.env.BETTER_AUTH_TRUSTED_ORIGINS ??= "http://localhost:3001"
		const ctcFields = await import("@/modules/v1/qsign-signing/qsign-ctc-fields")
		jest.mocked(ctcFields.isCtcQuicksignProject).mockResolvedValue(ctc)
		const { QsignNotarizedPackageBuilder } = await import("./qsign-notarize-seal.service")
		const renderInput = qlegalRowsToNotarialRenderInput(ctcRows())
		class Builder extends QsignNotarizedPackageBuilder {
			constructor() {
				super({} as FilesService)
			}
			protected override async loadRenderInput() {
				return renderInput
			}
			protected override composePackage(input: NotarizedPackageInput) {
				captured.push(input)
				return Promise.resolve({ bytes: new Uint8Array() } as never)
			}
		}
		const original = await twoPageOriginal()
		captured = []
		await new Builder().compose({
			tx: {} as never,
			ctx: {
				scope: SCOPE,
				signedAt: new Date("2026-11-25T02:00:00.000Z"),
				prepared: { original: { fileObjectId: "file-1", bytes: original } },
			} as never,
			project: { id: "project-1", documentFileObjectId: "file-1" } as never,
			material: { signingKey: {}, certificate: {} } as never,
			orgSeal: null,
		})
		expect(captured).toHaveLength(1)
		return captured[0]!
	}

	it("a CTC: preframed copy pages and the CTC stamp", async () => {
		const input = await sealCompose(true)
		expect(input.preframedContentPages).toBe(true)
		expect(input.ctcCopyStamp).toBe(true)
		// The certificate's ENP signature is what the stamp prints.
		expect(input.renderInput.enp.signatureImage).toBeTruthy()
	})

	it("not a CTC: neither", async () => {
		const input = await sealCompose(false)
		expect(input.preframedContentPages).toBeUndefined()
		expect(input.ctcCopyStamp).toBeUndefined()
	})
})
