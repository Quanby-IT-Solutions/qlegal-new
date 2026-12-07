import { HttpException, HttpStatus, NotFoundException } from "@nestjs/common"
import { createRequire } from "node:module"
import path from "node:path"
import { getTableName } from "drizzle-orm"
import { PDFDocument } from "pdf-lib"

import {
	CERTIFICATE_RULE_I_LAYOUT_VERSION,
	certificateLayout,
	clauseKeyForRenderInput,
	enpCommissionVerifyUrl,
	loadNotarialAssets,
	renderNotarialFrame,
	RULE_I_SEAL_HEIGHT_PT,
	RULE_I_SEAL_WIDTH_PT,
	ruleISealQrText,
} from "@repo/notarial-pdf"
import { measurePdfLines, measurePdfStyle, type StyleRect } from "@repo/notarial-pdf/testing"

import { db } from "@/common/database/database.client"

import {
	certificatePrefillForPlacement,
	CTC_CERTIFICATE_CLAUSE_TEXT,
	enbDisplayFromEntryNumber,
	mapQlegalActType,
	mapQlegalNotarizationMode,
	mergeQuicksignEdstReceiptSources,
	notarialRenderInputFor,
	NOTARIO_COMPANY_NAME,
	NOTARIO_PRODUCT_NAME,
	pickRegistryActForDocument,
	prepareQlegalNotarialCertificate,
	qlegalRowsToNotarialRenderInput,
	renderQlegalNotarialCertificate,
	type QlegalNotarialRows,
	type QuicksignEdstReceiptSource,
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
		leftJoin: () => query,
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
			edstStamps: [],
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

/**
 * v11 (a new jurat) has no 216 x 108 Rule I box. Its compact notary card puts
 * the Supreme Court seal, the name, the roll line and a QR of the ENP
 * commission status URL side by side; the QR is the 41.02 pt square at x 249.824,
 * 266.891 + 10.418 pt below the page top (measured from the owner's reference).
 */
async function readCompactCard(
	bytes: Uint8Array,
	clause: Parameters<typeof certificateLayout>[2] = "JURAT",
	signerCount = 1
): Promise<{ text: string; qr: string }> {
	const { lines, rects } = await measurePdfLines(bytes)
	// The card's QR square moves down with the act's own closing text and one
	// signer row each; the layout is the one place that knows by how much.
	const box = certificateLayout(11, signerCount, clause).rects.notaryQr as StyleRect
	return {
		text: lines
			.map(line => line.text)
			.join(" ")
			.replace(/\s+/g, " "),
		qr: decodeSealQr(rects, box),
	}
}

type DrawnLine = { x: number; y: number; text: string }

/** The date slot is painted after the chrome run, so compare baselines. */
function expectActDate(lines: DrawnLine[], sworn: string, signed: string, jurat: boolean): void {
	// v11 sets the clause justified word by word, so the date can wrap across
	// two lines. Read the page in reading order and count the whole date: once
	// in the jurat's sentence, twice in an act with an opening and a closing
	// ("this <date>:" and "on this <date>.").
	const signedLine = lines.find(line => line.text.includes("Digitally signed on"))
	expect(signedLine?.text).toContain(signed)
	const rows: Array<{ y: number; parts: DrawnLine[] }> = []
	for (const line of [...lines].sort((a, b) => b.y - a.y || a.x - b.x)) {
		const row = rows.find(item => Math.abs(item.y - line.y) <= 1.5)
		if (row) row.parts.push(line)
		else rows.push({ y: line.y, parts: [line] })
	}
	const text = rows
		.map(row =>
			row.parts
				.sort((a, b) => a.x - b.x)
				.map(part => part.text)
				.join("")
		)
		.join(" ")
		.replace(/\s+/g, " ")
	expect(text.split(sworn).length - 1).toBe(jurat ? 1 : 2)
	if (!jurat) expect(text).toContain(`on this ${sworn}.`)
}

async function certificateLines(rows: QlegalNotarialRows): Promise<DrawnLine[]> {
	const bytes = await renderQlegalNotarialCertificate(qlegalRowsToNotarialRenderInput(rows))
	const { lines } = await measurePdfLines(bytes)
	return lines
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
				edstStamps: [],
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
		expect(mapQlegalNotarizationMode(null)).toBe("REN")
	})

	it("prints the Certified True Copy certificate for copy_certification (RON-129)", () => {
		expect(mapQlegalActType("copy_certification")).toBe("COPY_CERTIFICATION")
		expect(mapQlegalActType("Certified True Copy")).toBe("COPY_CERTIFICATION")
		const input = qlegalRowsToNotarialRenderInput({
			...baseRows(),
			notarizationType: "copy_certification",
		})
		expect(input.actType).toBe("COPY_CERTIFICATION")
		// The configured CTC wording (temporary until the official wording is supplied).
		expect(input.clauseText?.copyCertification).toBe(CTC_CERTIFICATE_CLAUSE_TEXT)
	})

	it("uses temporary CTC wording that certifies a compared, complete copy under both rules (RON-129)", () => {
		const clause = CTC_CERTIFICATE_CLAUSE_TEXT ?? ""
		expect(clause.length).toBeGreaterThan(0)
		expect(clause).toMatch(/^I, the undersigned Electronic Notary Public, HEREBY CERTIFY/)
		expect(clause).toContain("Electronic Notarial Book")
		expect(clause).toContain("compared the copy with that original")
		expect(clause).toContain("true, accurate and complete copy")
		expect(clause).toContain("A.M. No. 24-10-14-SC")
		expect(clause).toContain("A.M. No. 02-8-13-SC")
		// The record details are appended by buildCtcCertificateClause, never baked into the text.
		expect(clause).not.toMatch(/ENB Entry No\.|Request Reference No\./)
	})

	it("prints the CTC record details on the certificate page (RON-129)", () => {
		const input = qlegalRowsToNotarialRenderInput({
			...baseRows(),
			notarizationType: "copy_certification",
			ctc: {
				originalEntryNo: "62-23-11-2026",
				originalNotarizedOn: "November 10, 2026",
				certifiedOn: "November 25, 2026",
				referenceNo: "CTC-20261123-ABCDEF",
				requester: { userId: "client-1", name: "Juan Dela Cruz", email: "juan@example.com" },
			},
		})
		const clause = input.clauseText?.copyCertification ?? ""
		expect(clause).toContain("ENB Entry No. of the original: 62-23-11-2026")
		expect(clause).toContain("Date of original notarization: November 10, 2026")
		expect(clause).toContain("Date of certification: November 25, 2026")
		expect(clause).toContain("Request Reference No.: CTC-20261123-ABCDEF")
		expect(clause.startsWith(CTC_CERTIFICATE_CLAUSE_TEXT ?? "")).toBe(true)
	})

	it("prints eDST EXEMPT for a CTC, even one carrying eDST quoted while RON-223 was live (RON-234)", () => {
		const ctc = {
			originalEntryNo: "62-23-11-2026",
			originalNotarizedOn: "November 10, 2026",
			certifiedOn: "November 25, 2026",
			referenceNo: "CTC-20261123-ABCDEF",
			requester: { userId: "client-1", name: "Juan Dela Cruz", email: "juan@example.com" },
		}
		const plain = baseRows()
		const legacyQuotedWithEdst = qlegalRowsToNotarialRenderInput({
			...plain,
			notarizationType: "copy_certification",
			ctc,
			receipt: plain.receipt && {
				...plain.receipt,
				amountCentavos: 6000,
				atcCode: "DS114",
				edstCount: 2,
				notarizationType: "copy_certification",
			},
		})
		expect(legacyQuotedWithEdst.edst.status).toBe("EXEMPT")
		expect(legacyQuotedWithEdst.edst.reference).toBeNull()
		expect(legacyQuotedWithEdst.edst.amount).toBeNull()

		const feeOnly = qlegalRowsToNotarialRenderInput({
			...plain,
			notarizationType: "copy_certification",
			ctc,
			receipt: plain.receipt && {
				...plain.receipt,
				transactionNo: null,
				paidAt: null,
				amountCentavos: null,
				atcCode: null,
				edstCount: 0,
				notarizationType: "copy_certification",
			},
		})
		expect(feeOnly.edst.status).toBe("EXEMPT")

		// Non-CTC with the same receipt still prints eDST PAID.
		const regular = qlegalRowsToNotarialRenderInput({
			...plain,
			receipt: plain.receipt && { ...plain.receipt, amountCentavos: 6000, edstCount: 2 },
		})
		expect(regular.edst.status).toBe("PAID")
	})

	it("selects the Contract Affecting Land certificate from the receipt's document type", async () => {
		const plain = baseRows()
		const land = (documentType: string, notarizationType = "acknowledgment") =>
			baseRows({
				notarizationType,
				receipt: plain.receipt && { ...plain.receipt, documentType, notarizationType },
			})
		const input = qlegalRowsToNotarialRenderInput(land("Contract Affecting Land"))
		expect(input.instrument).toBe("CONTRACT_AFFECTING_LAND")
		expect(clauseKeyForRenderInput(input)).toBe("ACKNOWLEDGMENT_LAND")
		const lines = await certificateLines(land("Contract Affecting Land"))
		const text = lines
			.map(line => line.text)
			.join(" ")
			.replace(/\s+/g, " ")
			.replace(/\(\s+/g, "(")
			.replace(/\s+\)/g, ")")
		// The blanks print empty: the ENP plots and fills a text field on each.
		expect(text).toContain("consisting of ______________ (__) pages")
		expect(text).toContain("involves ______________ (__) parcel(s) of land")
		// Every other type keeps its act's own certificate.
		expect(qlegalRowsToNotarialRenderInput(plain).instrument).toBeUndefined()
		expect(clauseKeyForRenderInput(qlegalRowsToNotarialRenderInput(plain))).toBe("ACKNOWLEDGMENT")
		// The land certificate is an acknowledgment: a jurat keeps the jurat.
		const jurat = qlegalRowsToNotarialRenderInput(land("Contract Affecting Land", "jurat"))
		expect(clauseKeyForRenderInput(jurat)).toBe("JURAT")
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
		// Empty jsonb falls back to the scalar amount/ATC as one stamp.
		expect(input.edst.stamps).toEqual([{ amount: "PHP 250.00", dsCode: "DS010" }])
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
		// The Rule I painter does not draw sealImage. The product logo is not passed.
		expect(input.sealImage).not.toBe(loadNotarialAssets().notarioPhLogo)
		expect(input.notarialRegistryId).toBeUndefined()
	})

	it("maps a live NRID onto the render input and omits a stub or unsynced act", () => {
		const act = baseRows().act
		const live = qlegalRowsToNotarialRenderInput(
			baseRows({
				act: {
					...act,
					scExternalRef: "NRID-2026-0042|NRN-9",
					scEnvironment: "production",
				},
			})
		)
		expect(live.notarialRegistryId).toBe("NRID-2026-0042")
		expect(live.enb.display).toBe("15 - 3 - 10 - 2026")

		const stubEnvironment = qlegalRowsToNotarialRenderInput(
			baseRows({
				act: { ...act, scExternalRef: "NRID-2026-0042|NRN-9", scEnvironment: "stub" },
			})
		)
		expect(stubEnvironment.notarialRegistryId).toBeUndefined()

		const stubId = qlegalRowsToNotarialRenderInput(
			baseRows({
				act: { ...act, scExternalRef: "NRID-STUB-15|NRN-STUB", scEnvironment: "staging" },
			})
		)
		expect(stubId.notarialRegistryId).toBeUndefined()
		expect(stubId.enb).toEqual(live.enb)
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

	it("renders the v11 certificate for a QuickSign jurat and reads the name, roll, and QR from the compact card", async () => {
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

		const certificate = await readCompactCard(bytes)
		const card = await readSeal(frameBytes)
		expect(certificate.text).toContain(SEAL_NAME.toUpperCase())
		expect(certificate.text).toContain(ROLL)
		// v11's notary-card QR is the ENP commission status URL (PRD D19).
		expect(certificate.qr).toBe(enpCommissionVerifyUrl(VERIFY_ORIGIN, "NPN-77", ROLL))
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
		const certificate = await readCompactCard(bytes, "SIGNATURE_WITNESSING", 1)
		expect(certificate.text).toContain(SEAL_NAME.toUpperCase())
		expect(certificate.text).toContain(ROLL)
		expect(certificate.qr).toContain("/verify/enp-commission?commission=")
		expect(certificate.qr).not.toContain("/verify/document")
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

	it("prints the Manila act date in the clause and on the signature line for every act and mode", async () => {
		const notarizedAt = new Date("2026-11-10T16:30:00.000Z")
		const sworn = "11th day of November, 2026"
		const signed = "Digitally signed on 11 November 2026 / 00:30:00 (UTC+8:00)"
		const acts = ["jurat", "acknowledgment", "oath", "signature_witnessing"] as const
		const modes = ["in_person", "remote"] as const

		for (const notarizationType of acts) {
			for (const sessionMode of modes) {
				const lines = await certificateLines(
					baseRows({ notarizationType, sessionMode, notarizedAt })
				)
				expectActDate(lines, sworn, signed, notarizationType === "jurat")
			}
		}

		const stillTenth = await certificateLines(
			baseRows({
				notarizationType: "jurat",
				sessionMode: "in_person",
				notarizedAt: new Date("2026-11-10T15:30:00.000Z"),
			})
		)
		expectActDate(
			stillTenth,
			"10th day of November, 2026",
			"Digitally signed on 10 November 2026 / 23:30:00 (UTC+8:00)",
			true
		)
		expect(stillTenth.some(line => line.text.includes("11th day of November"))).toBe(false)
	}, 60_000)

	it("gives oath and signature witnessing their own recital in both modes", async () => {
		const notarizedAt = new Date("2026-11-10T16:30:00.000Z")
		const sworn = "11th day of November, 2026"
		const oath =
			"The affiant was identified through competent evidence of identity and declared under oath (or affirmation) and under penalty of law that the statements in the foregoing electronic document are true and correct based on personal knowledge and/or authentic records."
		const witnessed =
			"The affiant was identified through competent evidence of identity and signed the foregoing electronic document in my full view."
		const ack =
			"acknowledged that the same is their free act and voluntary deed. This instrument, consisting of one (1) page, including this page where the acknowledgment is written"
		const witnessedLine = `IN WITNESS of the foregoing, I have set my signature and seal on this instrument on this ${sworn}.`

		for (const sessionMode of ["in_person", "remote"] as const) {
			const text = async (
				notarizationType: "jurat" | "acknowledgment" | "oath" | "signature_witnessing"
			) => {
				const bytes = await renderQlegalNotarialCertificate(
					qlegalRowsToNotarialRenderInput(baseRows({ notarizationType, sessionMode, notarizedAt }))
				)
				const { runs } = await measurePdfStyle(bytes)
				const clusters: { y: number; parts: { x: number; text: string }[] }[] = []
				for (const run of [...runs].sort((a, b) => b.y - a.y || a.x - b.x)) {
					const cluster = clusters.find(item => Math.abs(item.y - run.y) <= 1.5)
					if (cluster) cluster.parts.push({ x: run.x, text: run.text })
					else clusters.push({ y: run.y, parts: [{ x: run.x, text: run.text }] })
				}
				return clusters
					.map(cluster =>
						cluster.parts
							.sort((a, b) => a.x - b.x)
							.map(part => part.text)
							.join("")
					)
					.join(" ")
					.replace(/\s+/g, " ")
			}

			const jurat = await text("jurat")
			const acknowledgment = await text("acknowledgment")
			const oathText = await text("oath")
			const signature = await text("signature_witnessing")

			expect(jurat).toContain(
				`SUBSCRIBED AND SWORN to before me through electronic means this ${sworn}, in accordance with the Rules on Electronic Notarization, with the affiant showing the following competent evidence of identity.`
			)
			expect(jurat).not.toContain("free act and voluntary deed")
			expect(jurat).not.toContain("penalty of law")

			expect(acknowledgment).toContain(ack)
			expect(acknowledgment).toContain(witnessedLine)
			expect(acknowledgment.toLowerCase()).not.toContain("penalty of law")

			expect(oathText).toContain("AFFIRMATION OR OATH")
			expect(oathText).toContain(oath)
			expect(oathText).toContain(witnessedLine)
			expect(oathText.toLowerCase()).not.toContain("acknowledgment")
			expect(oathText).not.toContain("free act and voluntary deed")
			expect(oathText).not.toContain("in my full view")

			expect(signature).toContain("SIGNATURE WITNESSING")
			expect(signature).toContain(witnessed)
			expect(signature).toContain(witnessedLine)
			expect(signature.toLowerCase()).not.toContain("acknowledgment")
			expect(signature).not.toContain("free act and voluntary deed")
			expect(signature).not.toContain("penalty of law")
		}
	}, 60_000)

	it("merges a complete review-file eDST receipt over a quote-only appointment document row", () => {
		const quoteOnly: QuicksignEdstReceiptSource = {
			transactionNo: null,
			paidAt: null,
			amountCentavos: 3000,
			atcCode: "DS114",
			edstCount: 1,
			edstStamps: [],
			edstEntryNumber: null,
			documentType: "ORUS-Guide",
			notarizationType: "acknowledgment",
		}
		const savedReview: QuicksignEdstReceiptSource = {
			transactionNo: "324-155-12-2026",
			paidAt: PAID_AT,
			amountCentavos: 4500,
			atcCode: "DS114",
			edstCount: 1,
			edstStamps: [{ amountCentavos: 4500, atcCode: "DS114" }],
			edstEntryNumber: "324-155-12-2026",
			documentType: "ORUS-Guide",
			notarizationType: "acknowledgment",
		}
		expect(mergeQuicksignEdstReceiptSources(quoteOnly, savedReview)).toMatchObject({
			transactionNo: "324-155-12-2026",
			paidAt: PAID_AT,
			amountCentavos: 4500,
			atcCode: "DS114",
			edstEntryNumber: "324-155-12-2026",
			documentType: "ORUS-Guide",
		})
		expect(mergeQuicksignEdstReceiptSources(null, savedReview)?.transactionNo).toBe(
			"324-155-12-2026"
		)
		expect(mergeQuicksignEdstReceiptSources(quoteOnly, null)?.atcCode).toBe("DS114")
		const appointmentReceipt = {
			...quoteOnly,
			transactionNo: "BIR-REF-7781",
			paidAt: PAID_AT,
			amountCentavos: 25000,
			atcCode: "DS010",
		}
		expect(mergeQuicksignEdstReceiptSources(appointmentReceipt, savedReview)).toMatchObject({
			transactionNo: "BIR-REF-7781",
			amountCentavos: 25000,
			atcCode: "DS010",
		})
	})

	it("prefills placement from the appointment, the register, eDST and signer identity", async () => {
		const tables = quicksignTables()
		const document = tables.appointment_documents?.[0]
		if (document) document.notarizationType = "acknowledgment"
		installDb(tables)
		const now = new Date("2026-11-13T02:30:00.000Z")
		const placement = await certificatePrefillForPlacement(
			{ kind: "quicksign", projectId: "project-1" },
			{ notarizedAt: now, verifyOrigin: VERIFY_ORIGIN }
		)
		expect(placement.actType).toBe("ACKNOWLEDGMENT")
		expect(placement.clause).toBe("ACKNOWLEDGMENT")
		expect(placement.signerCount).toBe(1)
		expect(placement.prefill.enbEntry).toBe("15 - 3 - 10 - 2026")
		expect(placement.prefill.edstLabel).toBe("eDST PAID")
		expect(placement.prefill.edstDetails.join(" ")).toContain("PHP 250.00")
		expect(placement.prefill.edstDetails.join(" ")).toContain("BIR-REF-7781")
		expect(placement.prefill.swornDate).toBe("13th day of November, 2026")
		expect(placement.prefill.signedStamp).toBe(
			"Digitally signed on 13 November 2026 / 10:30:00 (UTC+8:00)"
		)
		expect(placement.prefill.ipLocation).toBe("IP Geolocation: Cebu City, Cebu, Philippines")
		expect(placement.prefill.signerDetails?.[0]).toEqual({
			name: "Ada Lovelace",
			identity: "LTO Driver's License No. DL-100",
			issuance: "15 January 2020 | Cebu City",
		})
		expect(placement.prefill.notary?.name).toBe(SEAL_NAME)
	})

	it("prefills IEN QuickSign eDST from the review file when the appointment row is quote-only", async () => {
		const tables = quicksignTables()
		const document = tables.appointment_documents?.[0]
		if (document) {
			document.transactionNo = null
			document.paidAt = null
			document.edstEntryNumber = null
			document.amountCentavos = 3000
			document.atcCode = "DS114"
			document.documentType = "ORUS-Guide"
			document.notarizationType = "acknowledgment"
		}
		tables.document_review_request_files = [
			{
				reviewRequestId: "review-1",
				transactionNo: "324-155-12-2026",
				paidAt: PAID_AT,
				amountCentavos: 4500,
				atcCode: "DS114",
				edstCount: 1,
				edstStamps: [{ amountCentavos: 4500, atcCode: "DS114" }],
				edstEntryNumber: "324-155-12-2026",
				documentType: "ORUS-Guide",
				notarizationType: "acknowledgment",
				quicksignProjectId: "project-1",
			},
		]
		tables.document_review_requests = [
			{
				id: "review-1",
				sessionMode: "in_person",
				notarizationType: "acknowledgment",
			},
		]
		installDb(tables)
		const placement = await certificatePrefillForPlacement(
			{ kind: "quicksign", projectId: "project-1" },
			{ notarizedAt: NOTARIZED_AT, verifyOrigin: VERIFY_ORIGIN }
		)
		const details = placement.prefill.edstDetails.join(" ")
		expect(placement.prefill.edstLabel).toBe("eDST PAID")
		expect(details).toContain("PHP 45.00")
		expect(details).toContain("324-155-12-2026")
		expect(details).toContain("14.Oct.2026 09.30")
		expect(details).toContain("DS114")
		expect(details).toContain("ORUS-Guide")
		expect(details).not.toContain("PHP 30.00")
	})

	it("maps multi-stamp eDST onto the certificate and joins amounts/ATCs on the five lines", async () => {
		const rows = baseRows({
			receipt: {
				transactionNo: "BIR-REF-7781",
				paidAt: PAID_AT,
				amountCentavos: 7500,
				atcCode: "DS2114",
				edstCount: 2,
				edstStamps: [
					{ amountCentavos: 3000, atcCode: "DS2114" },
					{ amountCentavos: 4500, atcCode: "DS0100" },
				],
				edstEntryNumber: ENTRY,
				documentType: "Special Power of Attorney",
				notarizationType: "acknowledgment",
			},
		})
		const input = qlegalRowsToNotarialRenderInput(rows)
		expect(input.edst.amount).toBe("PHP 75.00")
		expect(input.edst.dsCode).toBe("DS2114")
		expect(input.edst.stamps).toEqual([
			{ amount: "PHP 30.00", dsCode: "DS2114" },
			{ amount: "PHP 45.00", dsCode: "DS0100" },
		])
		const page = (await certificateLines(rows)).map(line => line.text).join(" ")
		expect(page).toContain("PHP 30.00 / PHP 45.00")
		expect(page).toContain("DS2114 / DS0100")
		expect(page).toContain("BIR-REF-7781")
	})

	it("prefills placement with joined multi-stamp eDST lines", async () => {
		const tables = quicksignTables()
		const document = tables.appointment_documents?.[0]
		if (document) {
			document.notarizationType = "acknowledgment"
			document.amountCentavos = 7500
			document.atcCode = "DS2114"
			document.edstCount = 2
			document.edstStamps = [
				{ amountCentavos: 3000, atcCode: "DS2114" },
				{ amountCentavos: 4500, atcCode: "DS0100" },
			]
		}
		installDb(tables)
		const placement = await certificatePrefillForPlacement(
			{ kind: "quicksign", projectId: "project-1" },
			{ notarizedAt: NOTARIZED_AT, verifyOrigin: VERIFY_ORIGIN }
		)
		expect(placement.prefill.edstLabel).toBe("eDST PAID")
		expect(placement.prefill.edstDetails[0]).toBe("PHP 30.00 / PHP 45.00")
		expect(placement.prefill.edstDetails[3]).toBe("DS2114 / DS0100")
		expect(placement.prefill.edstDetails[1]).toBe("BIR-REF-7781")
	})

	it("leaves ENB blank and does not throw when the register, receipt and OCR are missing", async () => {
		const tables = quicksignTables()
		delete tables.registry_acts
		tables.appointment_documents = []
		tables.hyperverge_transactions = []
		tables.audit_events = []
		const profile = tables.client_profiles?.[0]
		if (profile) profile.governmentIdType = null
		const enp = tables.enp_profiles?.[0]
		if (enp) enp.cityProvince = null
		installDb(tables)
		const placement = await certificatePrefillForPlacement(
			{ kind: "quicksign", projectId: "project-1" },
			{ notarizedAt: NOTARIZED_AT, verifyOrigin: VERIFY_ORIGIN }
		)
		expect(placement.prefill.enbEntry).toBe("")
		expect(placement.prefill.edstLabel).toBe("eDST EXEMPT")
		expect(placement.prefill.edstDetails).toEqual([])
		expect(placement.prefill.signerDetails?.[0]?.identity).toBe("")
		expect(placement.prefill.signerDetails?.[0]?.issuance).toBe("")
		expect(placement.prefill.ipLocation).toBe("IP Geolocation: Not available")
		expect(placement.prefill.swornDate).toContain("2026")
	})

	it("reads signer ID evidence from HyperVerge logs for placement and for the seal", async () => {
		const tables = quicksignTables()
		const txn = tables.hyperverge_transactions?.[0]
		if (txn) {
			txn.hvTransactionId = "hv-ada"
			txn.ocrJson = { mergedFields: { fullName: "Ada Lovelace" } }
			txn.rawResponseJson = { workflowKind: "onboarding" }
		}
		const profile = tables.client_profiles?.[0]
		if (profile) profile.governmentIdType = null
		installDb(tables)
		const kycLogs = {
			getKycLogs: jest.fn(async () => ({
				status: "success",
				result: {
					results: [
						{
							module: "id_validation",
							fieldsExtracted: {
								idType: "passport",
								idNumber: "P9988",
								dateOfIssue: "2021-05-02",
								placeOfIssue: "Manila",
							},
						},
					],
				},
			})),
		}
		const placement = await certificatePrefillForPlacement(
			{ kind: "quicksign", projectId: "project-1" },
			{ notarizedAt: NOTARIZED_AT, verifyOrigin: VERIFY_ORIGIN, kycLogs: kycLogs as never }
		)
		expect(kycLogs.getKycLogs).toHaveBeenCalledWith("hv-ada")
		expect(placement.prefill.signerDetails?.[0]).toEqual({
			name: "Ada Lovelace",
			identity: "Philippine Passport No. P9988",
			issuance: "2 May 2021 | Manila",
		})
		kycLogs.getKycLogs.mockClear()
		const sealed = await notarialRenderInputFor(
			{ kind: "quicksign", projectId: "project-1" },
			{ notarizedAt: NOTARIZED_AT, verifyOrigin: VERIFY_ORIGIN, kycLogs: kycLogs as never }
		)
		expect(kycLogs.getKycLogs).toHaveBeenCalledWith("hv-ada")
		expect(sealed.affiants[0]?.competentEvidence).toMatchObject({
			idType: "Philippine Passport",
			idNumber: "P9988",
			issuedOn: "2021-05-02",
			issuedPlace: "Manila",
		})
	})

	it("prints a super admin's manual ID record without calling HyperVerge", async () => {
		const tables = quicksignTables()
		const txn = tables.hyperverge_transactions?.[0]
		if (txn) {
			txn.hvTransactionId = null
			txn.source = "admin_manual"
			txn.rawResponseJson = {
				source: "admin_manual",
				workflowKind: "onboarding",
				documentType: "Philippine Postal ID",
			}
			txn.ocrJson = {
				hvTransactionId: null,
				source: "admin_manual",
				modules: [],
				mergedFields: {
					documentType: "Philippine Postal ID",
					idType: "Philippine Postal ID",
					idNumber: "PRN-5521",
					dateOfIssue: "2023-03-14",
					placeOfIssue: "PHLPost Legazpi",
					expiryDate: "2028-03-14",
				},
				userDetails: null,
			}
		}
		const profile = tables.client_profiles?.[0]
		if (profile) profile.governmentIdType = "Philippine Postal ID"
		installDb(tables)
		const kycLogs = { getKycLogs: jest.fn() }
		const placement = await certificatePrefillForPlacement(
			{ kind: "quicksign", projectId: "project-1" },
			{ notarizedAt: NOTARIZED_AT, verifyOrigin: VERIFY_ORIGIN, kycLogs: kycLogs as never }
		)
		expect(placement.prefill.signerDetails?.[0]).toEqual({
			name: "Ada Lovelace",
			identity: "Philippine Postal ID No. PRN-5521",
			issuance: "14 March 2023 | PHLPost Legazpi",
		})
		const sealed = await notarialRenderInputFor(
			{ kind: "quicksign", projectId: "project-1" },
			{ notarizedAt: NOTARIZED_AT, verifyOrigin: VERIFY_ORIGIN, kycLogs: kycLogs as never }
		)
		expect(sealed.affiants[0]?.competentEvidence).toMatchObject({
			idType: "Philippine Postal ID",
			idNumber: "PRN-5521",
			issuedOn: "2023-03-14",
			issuedPlace: "PHLPost Legazpi",
		})
		expect(kycLogs.getKycLogs).not.toHaveBeenCalled()
	})

	// BC-14: IEN reserves the entry on the review upload's file, a different file from the
	// QuickSign document, so the appointment holds an orphan reservation and the real act.
	function ienTwoActs(): Row[] {
		return [
			{
				actNumber: "14",
				actType: "jurat",
				title: "Affidavit",
				pageNo: "8",
				bookNo: "10",
				entryNumber: "14-008-10-2026",
				executedAt: new Date("2026-10-15T02:00:00.000Z"),
				appointmentId: "appt-1",
				description: "qlegal-file:review-file",
				completionStatus: "incomplete",
			},
			{
				actNumber: "15",
				actType: "jurat",
				title: "Affidavit",
				pageNo: "9",
				bookNo: "10",
				entryNumber: "15-009-10-2026",
				executedAt: new Date("2026-10-15T02:00:00.000Z"),
				appointmentId: "appt-1",
				description: "qlegal-file:file-1",
				completionStatus: "completed",
			},
		]
	}

	it("BC-14: meeting placement prints the act on the book for this document when the appointment has two", async () => {
		const tables = meetingTables()
		tables.registry_acts = ienTwoActs()
		const document = tables.appointment_documents?.[0]
		if (document) document.edstEntryNumber = null
		installDb(tables)
		const placement = await certificatePrefillForPlacement(
			{ kind: "meeting", appointmentId: "appt-1", documentFileObjectId: "file-1" },
			{ notarizedAt: NOTARIZED_AT, verifyOrigin: VERIFY_ORIGIN }
		)
		expect(placement.prefill.enbEntry).toBe("15 - 9 - 10 - 2026")
	})

	it("BC-14: quicksign placement prefers the document's act over the orphan on the receipt entry", async () => {
		const tables = quicksignTables()
		tables.registry_acts = ienTwoActs()
		const document = tables.appointment_documents?.[0]
		if (document) document.edstEntryNumber = "14-008-10-2026"
		installDb(tables)
		const placement = await certificatePrefillForPlacement(
			{ kind: "quicksign", projectId: "project-1" },
			{ notarizedAt: NOTARIZED_AT, verifyOrigin: VERIFY_ORIGIN }
		)
		expect(placement.prefill.enbEntry).toBe("15 - 9 - 10 - 2026")
	})

	it("BC-14: meeting placement shows the entry locked on the linked IEN review receipt before any act", async () => {
		const tables = meetingTables()
		delete tables.registry_acts
		const document = tables.appointment_documents?.[0]
		if (document) document.edstEntryNumber = null
		tables.document_review_request_files = [
			{
				reviewRequestId: "review-1",
				transactionNo: "BIR-REF-7781",
				paidAt: PAID_AT,
				amountCentavos: 25000,
				atcCode: "DS010",
				edstCount: 1,
				edstStamps: [],
				edstEntryNumber: "14-008-10-2026",
				documentType: "Affidavit",
				notarizationType: "jurat",
			},
		]
		installDb(tables)
		const placement = await certificatePrefillForPlacement(
			{ kind: "meeting", appointmentId: "appt-1", documentFileObjectId: "file-1" },
			{ notarizedAt: NOTARIZED_AT, verifyOrigin: VERIFY_ORIGIN }
		)
		expect(placement.prefill.enbEntry).toBe("14 - 8 - 10 - 2026")
	})

	it("BC-14: the sealed meeting certificate takes the document's act, not the orphan", async () => {
		const tables = meetingTables()
		tables.registry_acts = ienTwoActs()
		const document = tables.appointment_documents?.[0]
		if (document) document.edstEntryNumber = null
		installDb(tables)
		const sealed = await notarialRenderInputFor(
			{ kind: "meeting", appointmentId: "appt-1", documentFileObjectId: "file-1" },
			{ notarizedAt: NOTARIZED_AT, verifyOrigin: VERIFY_ORIGIN }
		)
		expect(sealed.enb.display).toBe("15 - 9 - 10 - 2026")
	})

	// RON-235: no principal signs a Certified True Copy, so its signer table is one N/A row.
	function ctcQuicksignTables(appointmentId: string | null): Record<string, Row[]> {
		const tables = quicksignTables()
		return {
			...tables,
			quicksign_projects: [
				{
					id: "project-1",
					enpUserId: "enp-1",
					documentFileObjectId: "file-1",
					appointmentId,
					signingMode: "pre_signed",
				},
			],
			// The ENP certifies alone: no principal on the QuickSign project.
			quicksign_signers: [],
			appointments: appointmentId ? (tables.appointments ?? []) : [],
			appointment_documents: [],
			document_review_request_files: [
				{
					reviewRequestId: "review-ctc",
					transactionNo: null,
					paidAt: null,
					amountCentavos: null,
					atcCode: null,
					edstCount: 0,
					edstStamps: [],
					edstEntryNumber: ENTRY,
					documentType: "Certified True Copy",
					notarizationType: "copy_certification",
				},
			],
			document_review_requests: [
				{
					sessionMode: "in_person",
					notarizationType: "copy_certification",
					ctcStage: "certifying",
					referenceNo: "CTC-20261123-ABCDEF",
					clientUserId: "user-ada",
					clientName: "Ada Lovelace",
					clientEmail: "ada@example.com",
					originalEntryNo: "62-23-11-2026",
					originalActNumber: "62",
					originalExecutedAt: new Date("2026-11-10T02:00:00.000Z"),
				},
			],
		}
	}

	const NOT_APPLICABLE_ROW = { name: "N/A", identity: "N/A", issuance: "N/A" }
	const NOT_APPLICABLE_AFFIANT = {
		fullName: "N/A",
		competentEvidence: { idType: "N/A", idNumber: "", issuedOn: "", issuedPlace: "N/A" },
	}

	it.each([
		["not linked to an appointment yet", null],
		["linked to its appointment", "appt-1"],
	])(
		"RON-235: a CTC project %s prints one N/A signer row in the preview and on the seal",
		async (_label, appointmentId) => {
			installDb(ctcQuicksignTables(appointmentId))
			const ref = { kind: "quicksign", projectId: "project-1" } as const
			const options = { notarizedAt: NOTARIZED_AT, verifyOrigin: VERIFY_ORIGIN }

			const placement = await certificatePrefillForPlacement(ref, options)
			expect(placement.actType).toBe("COPY_CERTIFICATION")
			expect(placement.signerCount).toBe(1)
			expect(placement.prefill.signers).toEqual(["N/A"])
			expect(placement.prefill.signerDetails).toEqual([NOT_APPLICABLE_ROW])

			const sealed = await notarialRenderInputFor(ref, options)
			expect(sealed.actType).toBe("COPY_CERTIFICATION")
			expect(sealed.affiants).toEqual([NOT_APPLICABLE_AFFIANT])
			// The CTC record details still print (found through the review file).
			expect(sealed.clauseText?.copyCertification).toContain(
				"Request Reference No.: CTC-20261123-ABCDEF"
			)
			// No requester line: the requesting client is not named as a signer.
			expect(JSON.stringify(sealed)).not.toContain("Ada Lovelace")
		}
	)

	it("RON-235: a non-CTC project still prints its real signer", async () => {
		installDb(quicksignTables())
		const ref = { kind: "quicksign", projectId: "project-1" } as const
		const options = { notarizedAt: NOTARIZED_AT, verifyOrigin: VERIFY_ORIGIN }
		const placement = await certificatePrefillForPlacement(ref, options)
		expect(placement.prefill.signers).toEqual(["Ada Lovelace"])
		const sealed = await notarialRenderInputFor(ref, options)
		expect(sealed.affiants.map(affiant => affiant.fullName)).toEqual(["Ada Lovelace"])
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

describe("qlegal notarial render adapter: pre-signed (attestation path) affiants", () => {
	jest.setTimeout(60_000)

	function preSignedTables(extra: Record<string, Row[]>): Record<string, Row[]> {
		const tables = quicksignTables()
		return {
			...tables,
			quicksign_projects: [
				{
					id: "project-1",
					enpUserId: "enp-1",
					documentFileObjectId: "file-1",
					appointmentId: "appt-1",
					signingMode: "pre_signed",
				},
			],
			// The attestation path never adds the principal to QSign.
			quicksign_signers: [],
			meeting_signature_requests: [],
			ien_notarial_attestations: [],
			...extra,
		}
	}

	const ref = { kind: "quicksign" as const, projectId: "project-1" }
	const options = { notarizedAt: NOTARIZED_AT, verifyOrigin: VERIFY_ORIGIN }

	it("counts the principal assigned on the meeting document as the affiant", async () => {
		installDb(
			preSignedTables({
				meeting_signature_requests: [
					{
						userId: "user-ada",
						email: "ada@example.com",
						name: "Ada Lovelace",
						sequence: 1,
						role: "principal",
					},
				],
			})
		)
		const input = await notarialRenderInputFor(ref, options)
		expect(input.affiants).toHaveLength(1)
		expect(input.affiants[0]?.fullName).toContain("Ada")
	})

	it("counts a principal who recorded the party attestation on this document", async () => {
		installDb(
			preSignedTables({
				ien_notarial_attestations: [
					{ userId: "user-ada", email: "ada@example.com", name: "Ada Lovelace", role: "principal" },
					// The ENP's own certification is never an affiant.
					{ userId: "enp-1", email: "elena@notario.example", name: "Elena", role: "enp" },
				],
			})
		)
		const input = await notarialRenderInputFor(ref, options)
		expect(input.affiants).toHaveLength(1)
		expect(input.affiants[0]?.fullName).toContain("Ada")
	})

	it("falls back to the booking client when no principal is assigned yet", async () => {
		const tables = preSignedTables({})
		// The mocked db ignores WHERE: put the client first so the users lookup returns them.
		tables.users = [...(tables.users ?? [])].reverse()
		installDb(tables)
		const input = await notarialRenderInputFor(ref, options)
		expect(input.affiants).toHaveLength(1)
		expect(input.affiants[0]?.fullName).toContain("Ada")
	})

	it("leaves the live path alone: a live document with no QSign parties still refuses", async () => {
		const tables = preSignedTables({
			meeting_signature_requests: [
				{
					userId: "user-ada",
					email: "ada@example.com",
					name: "Ada Lovelace",
					sequence: 1,
					role: "principal",
				},
			],
		})
		const project = tables.quicksign_projects?.[0]
		if (project) project.signingMode = "live"
		installDb(tables)
		const error = await notarialRenderInputFor(ref, options).catch(caught => caught)
		expect(String((error as Error).message)).toContain("At least one affiant is required")
	})
})

describe("pickRegistryActForDocument (BC-14)", () => {
	const at = new Date("2026-12-02T03:16:00.000Z")
	const act = (overrides: Record<string, unknown>) => ({
		actNumber: "1",
		actType: "jurat",
		title: "Affidavit",
		pageNo: "1",
		bookNo: "12",
		entryNumber: "1-001-12-2026",
		executedAt: at,
		appointmentId: "appt-1",
		description: null,
		completionStatus: "completed",
		...overrides,
	})
	const orphan = act({
		actNumber: "14",
		entryNumber: "14-008-12-2026",
		description: "qlegal-file:review-file",
		completionStatus: "incomplete",
	})
	const real = act({
		actNumber: "15",
		entryNumber: "15-009-12-2026",
		description: "qlegal-file:qs-file|qlegal-mode:live",
	})

	it("prefers the act marked for the document over the receipt entry's orphan", () => {
		expect(
			pickRegistryActForDocument([orphan, real], {
				entryNumber: "14-008-12-2026",
				appointmentId: "appt-1",
				documentFileObjectId: "qs-file",
			})
		).toBe(real)
	})

	it("finds the document's act with no entry on the receipt (the blank ENB box)", () => {
		expect(
			pickRegistryActForDocument([orphan, real], {
				entryNumber: null,
				appointmentId: "appt-1",
				documentFileObjectId: "qs-file",
			})
		).toBe(real)
	})

	it("falls back to the receipt entry when no act is marked for the document yet", () => {
		expect(
			pickRegistryActForDocument([orphan], {
				entryNumber: "14-008-12-2026",
				appointmentId: "appt-1",
				documentFileObjectId: "qs-file",
			})
		).toBe(orphan)
	})

	it("never takes another document's act as the only act on the appointment", () => {
		expect(
			pickRegistryActForDocument([real], {
				entryNumber: null,
				appointmentId: "appt-1",
				documentFileObjectId: "other-file",
			})
		).toBeNull()
		const unmarked = act({ description: null })
		expect(
			pickRegistryActForDocument([unmarked], {
				entryNumber: null,
				appointmentId: "appt-1",
				documentFileObjectId: "other-file",
			})
		).toBe(unmarked)
	})

	it("skips a voided act marked for the document", () => {
		const voided = act({ description: "qlegal-file:qs-file", completionStatus: "void" })
		expect(
			pickRegistryActForDocument([voided, real], {
				entryNumber: null,
				appointmentId: "appt-1",
				documentFileObjectId: "qs-file",
			})
		).toBe(real)
	})
})

describe("enbDisplayFromEntryNumber (BC-14)", () => {
	it("shows a locked receipt entry the way the act prints it", () => {
		expect(enbDisplayFromEntryNumber("14-008-12-2026")).toBe("14 - 8 - 12 - 2026")
		expect(enbDisplayFromEntryNumber(" 327-001-01-2027 ")).toBe("327 - 1 - 1 - 2027")
	})

	it("is blank for no entry or a malformed one", () => {
		expect(enbDisplayFromEntryNumber(null)).toBe("")
		expect(enbDisplayFromEntryNumber("")).toBe("")
		expect(enbDisplayFromEntryNumber("14-8-12-2026")).toBe("")
	})
})
