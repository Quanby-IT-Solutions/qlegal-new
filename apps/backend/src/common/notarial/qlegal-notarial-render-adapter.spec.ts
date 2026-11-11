import { HttpException, HttpStatus, NotFoundException } from "@nestjs/common"
import { createRequire } from "node:module"
import path from "node:path"
import { getTableName } from "drizzle-orm"
import { PDFDocument } from "pdf-lib"

import {
	CERTIFICATE_RULE_I_LAYOUT_VERSION,
	loadNotarialAssets,
	renderNotarialFrame,
	RULE_I_SEAL_HEIGHT_PT,
	RULE_I_SEAL_WIDTH_PT,
	ruleISealQrText,
} from "@repo/notarial-pdf"
import { measurePdfLines, type StyleRect } from "@repo/notarial-pdf/testing"

import { db } from "@/common/database/database.client"

import {
	mapQlegalActType,
	mapQlegalNotarizationMode,
	NOTARIO_COMPANY_NAME,
	NOTARIO_PRODUCT_NAME,
	prepareQlegalNotarialCertificate,
	qlegalRowsToNotarialRenderInput,
	renderQlegalNotarialCertificate,
	type QlegalNotarialRows,
} from "./qlegal-notarial-render-adapter"

jest.mock("@/common/database/database.client", () => ({
	db: {
		select: jest.fn(),
	},
}))

const requireFromNotarial = createRequire(
	path.resolve(__dirname, "../../../../../packages/notarial-pdf/package.json")
)

function notarialPdfDocument(): typeof PDFDocument {
	const loaded = requireFromNotarial("pdf-lib") as { PDFDocument: typeof PDFDocument }
	return loaded.PDFDocument
}
const jsQR = requireFromNotarial("jsqr") as (
	data: Uint8ClampedArray,
	width: number,
	height: number,
	options?: { inversionAttempts?: "dontInvert" | "onlyInvert" | "attemptBoth" | "invertFirst" }
) => { data: string } | null

type Row = Record<string, unknown>

const database = db as unknown as { select: jest.Mock }

const state: Record<string, Row[]> = {}

function rowsFor(table: unknown): Row[] {
	return state[getTableName(table as Parameters<typeof getTableName>[0])] ?? []
}

function chain(rows: Row[]) {
	const promise = Promise.resolve(rows)
	const query = Object.assign(promise, {
		limit: (count: number) => chain(rows.slice(0, count)),
		orderBy: () => query,
		innerJoin: () => query,
		where: () => query,
	})
	return query
}

const NOTARIZED_AT = new Date("2026-10-15T02:00:00.000Z")
const PAID_AT = new Date("2026-10-14T01:30:00.000Z")
const SEAL_NAME = "Elena Cruz Santos"
const ROLL = "88421"
const ENTRY = "15-003-10-2026"
const VERIFY_ORIGIN = "https://notario.ph"

function pngMagic(bytes: Uint8Array): boolean {
	return bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47
}

function baseRows(overrides: Partial<QlegalNotarialRows> = {}): QlegalNotarialRows {
	return {
		kind: "quicksign",
		enp: {
			userId: "enp-1",
			sealDisplayName: SEAL_NAME,
			firstName: "Elena Maria",
			middleName: "Bautista",
			lastName: "Santos",
			suffix: null,
			rollNo: ROLL,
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
			ledgerSignatureImageData: null,
			governmentIdType: null,
			latestHypervergeTxnId: null,
		},
		email: "elena@notario.example",
		act: {
			actNumber: "15",
			actType: "acknowledgment",
			title: "Special Power of Attorney",
			pageNo: "3",
			bookNo: "10",
			entryNumber: ENTRY,
			executedAt: new Date("2026-10-15T02:00:00.000Z"),
			appointmentId: "appt-1",
		},
		receipt: {
			transactionNo: "BIR-REF-7781",
			paidAt: PAID_AT,
			amountCentavos: 25000,
			atcCode: "DS010",
			edstCount: 1,
			edstEntryNumber: ENTRY,
			documentType: "Special Power of Attorney",
			notarizationType: "acknowledgment",
		},
		affiants: [
			{
				fullName: "Ada Lovelace",
				competentEvidence: {
					idType: "LTO Driver's License",
					idNumber: "DL-100",
					issuedOn: "2020-01-15",
					issuedPlace: "Cebu City",
				},
			},
		],
		notarizationType: "acknowledgment",
		sessionMode: "in_person",
		ipLocation: "Cebu City, Cebu, Philippines",
		notarizedAt: NOTARIZED_AT,
		verifyOrigin: VERIFY_ORIGIN,
		...overrides,
	}
}

function sealRect(rects: StyleRect[]): StyleRect {
	const found = rects.find(
		rect =>
			Math.abs(rect.width - RULE_I_SEAL_WIDTH_PT) <= 2 &&
			Math.abs(rect.height - RULE_I_SEAL_HEIGHT_PT) <= 2
	)
	if (!found) throw new Error("Rule I seal box was not painted")
	return found
}

function decodeSealQr(rects: StyleRect[], box: StyleRect): string {
	const scale = 8
	const width = Math.ceil(box.width * scale)
	const height = Math.ceil(box.height * scale)
	const data = new Uint8ClampedArray(width * height * 4)
	data.fill(255)
	for (const rect of rects) {
		if (!rect.filled || rect.grey > 0.4) continue
		if (rect.width > 20 || rect.height > 20) continue
		const x0 = Math.floor((rect.x - box.x) * scale)
		const y0 = Math.floor((box.y + box.height - (rect.y + rect.height)) * scale)
		const rw = Math.max(1, Math.ceil(rect.width * scale))
		const rh = Math.max(1, Math.ceil(rect.height * scale))
		for (let yy = 0; yy < rh; yy++) {
			for (let xx = 0; xx < rw; xx++) {
				const px = x0 + xx
				const py = y0 + yy
				if (px < 0 || py < 0 || px >= width || py >= height) continue
				const index = (py * width + px) * 4
				data[index] = 0
				data[index + 1] = 0
				data[index + 2] = 0
				data[index + 3] = 255
			}
		}
	}
	const decoded = jsQR(data, width, height, { inversionAttempts: "attemptBoth" })
	if (!decoded) throw new Error("QR in the Rule I seal did not decode")
	return decoded.data
}

async function readSeal(bytes: Uint8Array): Promise<{ text: string; qr: string }> {
	const { lines, rects } = await measurePdfLines(bytes)
	const box = sealRect(rects)
	return {
		text: lines
			.map(line => line.text)
			.join(" ")
			.replace(/\s+/g, " "),
		qr: decodeSealQr(rects, box),
	}
}

function expectHttp(error: unknown, status: number, code: string): Record<string, unknown> {
	expect(error).toBeInstanceOf(HttpException)
	const http = error as HttpException
	expect(http.getStatus()).toBe(status)
	const body = http.getResponse() as Record<string, unknown>
	expect(body.code).toBe(code)
	return body
}

function installDb(tables: Record<string, Row[]>): void {
	for (const key of Object.keys(state)) delete state[key]
	Object.assign(state, tables)
	database.select.mockImplementation(() => ({
		from: (table: unknown) => chain(rowsFor(table)),
	}))
}

function quicksignTables(sealName = SEAL_NAME, roll: string | null = ROLL): Record<string, Row[]> {
	return {
		quicksign_projects: [
			{
				id: "project-1",
				enpUserId: "enp-1",
				documentFileObjectId: "file-1",
				appointmentId: "appt-1",
			},
		],
		quicksign_signers: [
			{ email: "ada@example.com", firstName: "Ada", lastName: "Lovelace", sequence: 1 },
		],
		appointments: [
			{
				sessionMode: "in_person",
				notarizationType: "acknowledgment",
				clientUserId: "user-ada",
			},
		],
		appointment_documents: [
			{
				transactionNo: "BIR-REF-7781",
				paidAt: PAID_AT,
				amountCentavos: 25000,
				atcCode: "DS010",
				edstCount: 1,
				edstEntryNumber: ENTRY,
				documentType: "Special Power of Attorney",
				notarizationType: "jurat",
			},
		],
		enp_profiles: [
			{
				userId: "enp-1",
				sealDisplayName: sealName,
				firstName: "Elena Maria",
				middleName: "Bautista",
				lastName: "Santos",
				suffix: null,
				rollNo: roll,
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
				ledgerSignatureImageData: null,
				governmentIdType: null,
				latestHypervergeTxnId: null,
			},
		],
		users: [
			{ id: "enp-1", email: "elena@notario.example", name: "Elena Maria Santos" },
			{ id: "user-ada", email: "ada@example.com", name: "Ada Lovelace" },
		],
		client_profiles: [
			{
				userId: "user-ada",
				firstName: "Ada",
				middleName: "",
				lastName: "Lovelace",
				governmentIdType: "Driver's License",
				latestHypervergeTxnId: "txn-1",
			},
		],
		hyperverge_transactions: [
			{
				id: "txn-1",
				userId: "user-ada",
				status: "success",
				updatedAt: new Date("2026-10-01T00:00:00.000Z"),
				rawResponseJson: { workflowKind: "onboarding", documentType: "dl" },
				ocrJson: {
					mergedFields: {
						idNumber: "DL-100",
						dateOfIssue: "2020-01-15",
						placeOfIssue: "Cebu City",
					},
				},
			},
		],
		registry_acts: [
			{
				actNumber: "15",
				actType: "jurat",
				title: "Special Power of Attorney",
				pageNo: "3",
				bookNo: "10",
				entryNumber: ENTRY,
				executedAt: new Date("2026-10-15T02:00:00.000Z"),
				appointmentId: "appt-1",
			},
		],
		audit_events: [
			{
				payload: {
					allowed: true,
					details: {
						formattedAddress: "1 Host Street, Barangay, Cebu City, Cebu, 6000, Philippines",
					},
				},
			},
		],
	}
}

function meetingTables(): Record<string, Row[]> {
	const tables = quicksignTables()
	return {
		...tables,
		appointments: [
			{
				id: "appt-1",
				enpUserId: "enp-1",
				clientUserId: "user-ada",
				sessionMode: "remote",
				notarizationType: "acknowledgment",
			},
		],
		appointment_documents: [
			{
				...(tables.appointment_documents?.[0] ?? {}),
				notarizationType: "signature_witnessing",
			},
		],
		meeting_signature_requests: [
			{ userId: "user-ada", email: "ada@example.com", name: "Ada Lovelace", sequence: 1 },
		],
	}
}

describe("qlegal notarial render adapter", () => {
	jest.setTimeout(60_000)

	beforeEach(() => {
		installDb({})
	})

	it("maps document types to the four certificate acts and IEN or REN", () => {
		expect(mapQlegalActType("jurat")).toBe("JURAT")
		expect(mapQlegalActType("ACKNOWLEDGMENT")).toBe("ACKNOWLEDGMENT")
		expect(mapQlegalActType("oath_affirmation")).toBe("OATH")
		expect(mapQlegalActType("affirmation")).toBe("OATH")
		expect(mapQlegalActType("signature_witnessing")).toBe("SIGNATURE_WITNESSING")
		expect(mapQlegalActType("SIGNATURE WITNESSING")).toBe("SIGNATURE_WITNESSING")
		expect(mapQlegalNotarizationMode("in_person")).toBe("IEN")
		expect(mapQlegalNotarizationMode("remote")).toBe("REN")
		expect(mapQlegalNotarizationMode("hybrid")).toBe("REN")
	})

	it("builds NotarialRenderInput from an ENP profile, registry act, eDST receipt, and KYC", () => {
		const input = qlegalRowsToNotarialRenderInput(baseRows())
		expect(input.enp.fullName).toBe(SEAL_NAME)
		expect(input.enp.rollNumber).toBe(ROLL)
		expect(input.enp.commissionNumber).toBe("NPN-77")
		expect(input.enp.commissionValidUntil).toBe("2028-12-31")
		expect(input.enp.ptrNumber).toBe("PTR-1")
		expect(input.enp.ptrDate).toBe("2026-01-15")
		expect(input.enp.ptrPlace).toBe("Cebu City")
		expect(input.enp.ibpNumber).toBe("IBP-1")
		expect(input.enp.ibpDate).toBe("Jan 15, 2026")
		expect(input.enp.ibpChapter).toBe("Cebu")
		expect(input.enp.mcleComplianceNumber).toBe("MCLE-1")
		expect(input.enp.mcleComplianceDate).toBe("2026-01-15")
		expect(input.enp.ulasCompliance).toBe("ULAS-1")
		expect(input.enp.email).toBe("elena@notario.example")
		expect(input.enp.businessAddress).toBe("1 Host Street, Cebu")
		expect(input.enb).toEqual({
			docNo: 15,
			pageNo: 3,
			book: "10",
			series: "2026",
			display: "15 - 3 - 10 - 2026",
		})
		expect(input.edst.status).toBe("PAID")
		expect(input.edst.reference).toBe("BIR-REF-7781")
		expect(input.edst.amount).toBe("PHP 250.00")
		expect(input.edst.paidAt).toBe(PAID_AT)
		expect(input.edst.dsCode).toBe("DS010")
		expect(input.edst.docType).toBe("Special Power of Attorney")
		expect(input.affiants[0]?.fullName).toBe("Ada Lovelace")
		expect(input.actType).toBe("ACKNOWLEDGMENT")
		expect(input.mode).toBe("IEN")
		expect(input.ipLocation).toBe("Cebu City, Cebu, Philippines")
		expect(input.notarizedAt).toBe(NOTARIZED_AT)
		expect(input.verifyUrl).toBe(input.qrPayload)
		expect(input.verifyUrl).toBe(
			`https://notario.ph/verify/document?actNumber=${encodeURIComponent(ENTRY)}`
		)
		expect(pngMagic(input.sealImage)).toBe(true)
		expect(input.sealImage).toBe(loadNotarialAssets().notarioPhLogo)
	})

	it("keeps a meeting document on REN and signature witnessing", () => {
		const input = qlegalRowsToNotarialRenderInput(
			baseRows({
				kind: "meeting",
				sessionMode: "remote",
				notarizationType: "signature_witnessing",
			})
		)
		expect(input.mode).toBe("REN")
		expect(input.actType).toBe("SIGNATURE_WITNESSING")
	})

	it("renders the certificate and the Rule I seal for a QuickSign project and reads the name, roll, and QR", async () => {
		installDb(quicksignTables())
		const create = jest.spyOn(notarialPdfDocument(), "create")
		const bytes = await prepareQlegalNotarialCertificate(
			{ kind: "quicksign", projectId: "project-1" },
			{ notarizedAt: NOTARIZED_AT, verifyOrigin: VERIFY_ORIGIN }
		)
		expect(Buffer.from(bytes).subarray(0, 5).toString()).toBe("%PDF-")
		expect(create).toHaveBeenCalled()
		create.mockRestore()

		const framed = await PDFDocument.create()
		framed.addPage([595, 842])
		const verifyUrl = `https://notario.ph/verify/document?actNumber=${encodeURIComponent(ENTRY)}`
		await renderNotarialFrame(framed, {
			notary: { name: SEAL_NAME, rollNumber: ROLL },
			sealImage: loadNotarialAssets().notarioPhLogo,
			verifyUrl,
			totalPages: 1,
			layoutVersion: CERTIFICATE_RULE_I_LAYOUT_VERSION,
		})
		const frameBytes = await framed.save()
		const expectedQr = ruleISealQrText({
			fullName: SEAL_NAME,
			rollNumber: ROLL,
			verification: verifyUrl,
		})

		const certificate = await readSeal(bytes)
		const card = await readSeal(frameBytes)
		expect(certificate.text).toContain(SEAL_NAME.toUpperCase())
		expect(certificate.text).toContain(ROLL)
		expect(certificate.qr).toBe(expectedQr)
		expect(certificate.qr).toContain(verifyUrl)
		expect(card.text).toContain(SEAL_NAME)
		expect(card.text).toContain(ROLL)
		expect(card.qr).toBe(expectedQr)
	})

	it("renders a meeting document from signers and the registry act", async () => {
		installDb(meetingTables())
		const bytes = await prepareQlegalNotarialCertificate(
			{ kind: "meeting", appointmentId: "appt-1", documentFileObjectId: "file-1" },
			{ notarizedAt: NOTARIZED_AT, verifyOrigin: VERIFY_ORIGIN }
		)
		expect(Buffer.from(bytes).subarray(0, 5).toString()).toBe("%PDF-")
		const certificate = await readSeal(bytes)
		expect(certificate.text).toContain(SEAL_NAME.toUpperCase())
		expect(certificate.text).toContain(ROLL)
		expect(certificate.qr).toContain("https://notario.ph/verify/document")
	})

	it("returns 400 SEAL_NAME_TOO_LONG before any PDF bytes when the seal display name does not fit", async () => {
		installDb(quicksignTables("M".repeat(180)))
		const create = jest.spyOn(notarialPdfDocument(), "create")
		const error = await prepareQlegalNotarialCertificate(
			{ kind: "quicksign", projectId: "project-1" },
			{ notarizedAt: NOTARIZED_AT, verifyOrigin: VERIFY_ORIGIN }
		).catch(caught => caught)
		const body = expectHttp(error, HttpStatus.BAD_REQUEST, "SEAL_NAME_TOO_LONG")
		expect(body.message).toEqual(expect.stringContaining("Shorten the seal display name"))
		expect(body.message).toEqual(expect.stringContaining(NOTARIO_PRODUCT_NAME))
		expect(body.message).toEqual(expect.stringContaining(NOTARIO_COMPANY_NAME))
		expect(create).not.toHaveBeenCalled()
		create.mockRestore()
	})

	it("maps a missing roll number to 422 before any PDF bytes", async () => {
		installDb(quicksignTables(SEAL_NAME, ""))
		const create = jest.spyOn(notarialPdfDocument(), "create")
		const error = await prepareQlegalNotarialCertificate(
			{ kind: "quicksign", projectId: "project-1" },
			{ notarizedAt: NOTARIZED_AT, verifyOrigin: VERIFY_ORIGIN }
		).catch(caught => caught)
		const body = expectHttp(error, HttpStatus.UNPROCESSABLE_ENTITY, "NOTARIAL_RENDER_ERROR")
		expect(body.message).toEqual(expect.stringContaining("roll number"))
		expect(body.message).toEqual(expect.stringContaining(NOTARIO_PRODUCT_NAME))
		expect(create).not.toHaveBeenCalled()
		create.mockRestore()
	})

	it("maps a malformed QR payload to 422 with a clear message", async () => {
		const input = qlegalRowsToNotarialRenderInput(baseRows())
		input.qrPayload = "not a url"
		const create = jest.spyOn(notarialPdfDocument(), "create")
		const error = await renderQlegalNotarialCertificate(input).catch(caught => caught)
		const body = expectHttp(error, HttpStatus.UNPROCESSABLE_ENTITY, "NOTARIAL_RENDER_ERROR")
		expect(body.message).toEqual(expect.stringContaining("malformed QR payload"))
		expect(create).not.toHaveBeenCalled()
		create.mockRestore()
	})

	it("returns 404 when the QuickSign project does not exist", async () => {
		installDb({})
		const error = await prepareQlegalNotarialCertificate(
			{ kind: "quicksign", projectId: "missing" },
			{ notarizedAt: NOTARIZED_AT, verifyOrigin: VERIFY_ORIGIN }
		).catch(caught => caught)
		expect(error).toBeInstanceOf(NotFoundException)
	})
})
