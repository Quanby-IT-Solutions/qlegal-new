import { createHash } from "node:crypto"
import {
	PDFDocument,
	PDFHexString,
	rgb,
	StandardFonts,
	type PDFFont,
	type PDFImage,
	type PDFPage,
} from "pdf-lib"

import { resolveNotarialBookFooterFields, type DocumentAccessHistoryEntry } from "@repo/contracts"
import {
	drawLinkedQrCode,
	formatCertificateEnb,
	loadNotarialAssets,
	NOTARIZATION_MODE_LABELS,
	sanitizeWinAnsi,
} from "@repo/notarial-pdf"
import { decodeSignatureImageValue } from "@repo/qsign-contracts/signature-value"
import { TrustAnchorStore, verifyPadesSignatures } from "@repo/signing"

import { mapQlegalNotarizationMode } from "@/common/notarial/notarization-mode"

import { emailKey } from "./users-by-email"

export const NOT_RECORDED = "Not recorded"
export const SIGNATURE_ON_FILE = "Signature on file in sealed document"
export const SESSION_LOCATION_LABEL = "Session location check"
export const AT_SIGNING_LABEL = "At signing"
const SCAN_EXPLANATION =
	"Scanning this code opens the public verification page for this sealed document."

export type CertificateSignerRow = {
	name: string
	role: string
	email: string | null
	/** Government ID type, the same label the acknowledgment prints. */
	idVerification: string | null
	/**
	 * Where the signer was: the IP / location captured at the sign click when
	 * the audit row carries one (QUA-707), else the earlier session location
	 * check, else null (printed as "Not recorded").
	 */
	signingPlace: string | null
	signedAt: string | null
	/** Captured PNG or JPEG data URL. Typed ink is not an image and stays null. */
	signatureImage: string | null
	rollNumber?: string | null
	commissionNumber?: string | null
}

export type CertificateOfCompletionInput = {
	title: string
	verificationCode: string
	verifyUrl: string
	sha256: string
	sealedAt: Date
	/** Spaced notarial book entry, the same spelling as the notarized PDF. */
	enbEntryNumber: string | null
	notary: { name: string; rollNumber: string | null; commissionNumber: string | null }
	signers: CertificateSignerRow[]
	/** REN or IEN label, the same wording as the notarized PDF. */
	mode: string | null
	/** Pages in the sealed PDF. Null when the file cannot be read. */
	pageCount: number | null
	/** Issuer and serial from the sealed PDF's oldest CMS signature. */
	signingCertificate: { issuer: string | null; serial: string | null } | null
	/** BIR eDST transaction number from the appointment document, when entered. */
	edstPaymentRef: string | null
	history: DocumentAccessHistoryEntry[]
	generatedAt: Date
}

export type SignatureInkRow = {
	email: string | null
	role: string
	purpose: string | null
	signatureValue: string | null
	signatureType: string | null
	signedAt: Date | string | null
}

const PAGE = { width: 595.28, height: 841.89 }
const MARGIN = 40
const BOTTOM = 36
const INK = rgb(0.08, 0.09, 0.11)
const MUTED = rgb(0.35, 0.38, 0.42)
const RULE = rgb(0.82, 0.84, 0.86)
const ACCENT = rgb(0.09, 0.47, 0.33)
const BAND = rgb(0.93, 0.96, 0.94)
const SOFT = rgb(0.96, 0.97, 0.97)
const CARD_GAP = 8
const IMAGE_WELL = 32
const SEAL_SIZE = 52

const ROLE_LABELS: Record<string, string> = {
	principal: "Principal",
	witness: "Witness",
	enp: "Electronic Notary Public",
	notary: "Electronic Notary Public",
	guest: "Guest",
}

const FINGERPRINT_EXPLANATION =
	"This SHA-256 fingerprint identifies the sealed notarized PDF; a file with the same fingerprint is the same document."

type Face = { regular: PDFFont; bold: PDFFont; mono: PDFFont }
type InkColor = ReturnType<typeof rgb>

/** Philippine time, which is what the notarial record itself uses. */
export function manilaStamp(at: Date | string): string {
	const date = typeof at === "string" ? new Date(at) : at
	return `${date.toLocaleString("en-PH", {
		timeZone: "Asia/Manila",
		year: "numeric",
		month: "short",
		day: "2-digit",
		hour: "2-digit",
		minute: "2-digit",
		second: "2-digit",
		hour12: true,
	})} PHT`
}

/**
 * The spaced ENB spelling the notarized certificate prints (`34 - 34 - 11 - 2026`).
 * Built with `formatCertificateEnb`. A compact stored entry is split into those
 * four numbers first; it is never re-encoded with the compact formatter.
 */
export function spacedNotarialBookEntry(
	act: {
		actNumber?: string | null
		pageNo?: string | null
		bookNo?: string | null
		entryNumber?: string | null
		executedAt?: Date | string | null
	} | null
): string {
	if (!act) return NOT_RECORDED
	if (act.bookNo && act.pageNo && act.executedAt) {
		const footer = resolveNotarialBookFooterFields({
			bookNo: act.bookNo,
			pageNo: act.pageNo,
			executedAt: act.executedAt,
			actNumber: act.actNumber,
			entryNumber: act.entryNumber,
		})
		const spelled = footer ? spellFooter(footer) : null
		if (spelled) return spelled
	}
	const entry = act.entryNumber?.trim() ?? ""
	const parts = entry.split("-").map(part => Number(part))
	if (parts.length === 4 && parts.every(part => Number.isInteger(part) && part > 0)) {
		return formatCertificateEnb({
			docNo: parts[0]!,
			pageNo: parts[1]!,
			month: parts[2]!,
			seriesYear: parts[3]!,
		})
	}
	return NOT_RECORDED
}

function spellFooter(footer: {
	docNo: string
	pageNo: string
	bookNo: string
	seriesYear: string
}) {
	const docNo = Number(footer.docNo)
	const pageNo = Number(footer.pageNo)
	const month = Number(footer.bookNo)
	const seriesYear = Number(footer.seriesYear)
	if (![docNo, pageNo, month, seriesYear].every(part => Number.isInteger(part) && part > 0))
		return null
	return formatCertificateEnb({ docNo, pageNo, month, seriesYear })
}

/**
 * The mode line the notarized PDF prints.
 *
 * `mapQlegalNotarizationMode` sends hybrid and a missing mode to REN, which is
 * what that PDF does. In-person is IEN.
 */
export function notarizationModeLabel(sessionMode: string | null | undefined): string {
	const mode = mapQlegalNotarizationMode(
		sessionMode === "in_person" || sessionMode === "remote" || sessionMode === "hybrid"
			? sessionMode
			: null
	)
	return NOTARIZATION_MODE_LABELS[mode]
}

/**
 * RFC 2253 escapes a comma inside an organization as `\,`. Display text keeps
 * the comma, so `O=Quanby Solutions\, Inc.` reads `Quanby Solutions, Inc.`
 */
export function displayDistinguishedName(value: string): string {
	return value.replace(/\\([0-9A-Fa-f]{2}|.)/g, (_match, token: string) =>
		/^[0-9A-Fa-f]{2}$/.test(token) ? String.fromCharCode(Number.parseInt(token, 16)) : token
	)
}

/**
 * Issuer and serial of the ENP signature on a sealed package.
 *
 * `verifyPadesSignatures` walks `/ByteRange` from the start of the file, so the
 * first verdict is the oldest signature: the ENP's, before a later platform
 * seal. Its `certificate` is the `summarizeCertificate` result. The bytes are
 * the stored package from `readPackage`; encryption does not hide `/Contents`.
 * There is no lookup of the ENP's current certificate.
 */
export function signingCertificateFromPackage(
	bytes: Uint8Array
): { issuer: string; serial: string } | null {
	try {
		const verdict = verifyPadesSignatures(bytes, { anchors: TrustAnchorStore.empty() })
		const certificate = verdict.signatures[0]?.certificate
		const issuer = displayDistinguishedName(
			certificate?.issuerDistinguishedName?.trim() || certificate?.issuerCommonName?.trim() || ""
		)
		const serial = certificate?.serialNumber?.trim() || ""
		if (!issuer || !serial) return null
		return { issuer, serial }
	} catch {
		return null
	}
}

/**
 * The IP and coarse location captured on a signer's `field_signed` or
 * `completed` audit row at the moment of signing (QUA-707). Preferred over the
 * session check; absent facts stay absent rather than becoming placeholders.
 */
export function signingTimeLine(metadata: unknown): string | null {
	if (!metadata || typeof metadata !== "object" || Array.isArray(metadata)) return null
	const record = metadata as { clientIp?: unknown; location?: unknown }
	const ip = typeof record.clientIp === "string" ? record.clientIp.trim() : ""
	const location = typeof record.location === "string" ? record.location.trim() : ""
	if (!ip && !location) return null
	return `${AT_SIGNING_LABEL}: ${[location, ip].filter(Boolean).join(" · ")}`
}

/**
 * A lobby `session_location_verify` payload, labelled as a session check.
 * Signing does not store an address of its own. A refused check is not shown.
 */
export function sessionLocationLine(payload: unknown): string | null {
	if (!payload || typeof payload !== "object" || Array.isArray(payload)) return null
	const record = payload as {
		allowed?: boolean
		clientIp?: unknown
		details?: { formattedAddress?: unknown }
	}
	if (record.allowed !== true) return null
	const address =
		typeof record.details?.formattedAddress === "string"
			? record.details.formattedAddress.trim()
			: ""
	const ip = typeof record.clientIp === "string" ? record.clientIp.trim() : ""
	if (!address && !ip) return null
	return `${SESSION_LOCATION_LABEL}: ${[address, ip].filter(Boolean).join(" · ")}`
}

/** A stored signature value, when it is a PNG or JPEG the sealed PDF would stamp. */
export function capturedSignatureImage(value: string | null | undefined): string | null {
	const trimmed = value?.trim() ?? ""
	if (!trimmed) return null
	const url = trimmed.startsWith("data:image/") ? trimmed : `data:image/png;base64,${trimmed}`
	return decodeSignatureImageValue(url).ok ? url : null
}

/**
 * Image ink for each signer email, plus the ENP's ceremony image.
 *
 * The ENP image is the locked certificate field when that ink is a picture,
 * otherwise another notary signature image, otherwise the profile ledger image.
 * Typed names are not pictures and are left out.
 */
export function chooseSignatureInk(
	rows: SignatureInkRow[],
	ledger: { email: string | null; image: string | null } | null
): { byEmail: Map<string, string>; enpImage: string | null } {
	const byEmail = new Map<string, { image: string; at: number; purpose: boolean }>()
	let enp: { image: string; at: number; purpose: boolean } | null = null
	for (const row of rows) {
		const image = capturedSignatureImage(row.signatureValue)
		if (!image) continue
		const at = signedMillis(row.signedAt)
		const purpose = row.purpose === "notary_certificate_signature"
		const notary = row.role === "notary" || purpose
		if (notary) {
			const preferred = !enp || (purpose === enp.purpose ? at >= enp.at : purpose)
			if (preferred) enp = { image, at, purpose }
			continue
		}
		const key = emailKey(row.email)
		if (!key) continue
		const current = byEmail.get(key)
		if (!current || at >= current.at) byEmail.set(key, { image, at, purpose })
	}
	const ledgerImage = capturedSignatureImage(ledger?.image)
	return {
		byEmail: new Map([...byEmail].map(([key, value]) => [key, value.image])),
		enpImage: enp?.image ?? ledgerImage,
	}
}

function signedMillis(value: Date | string | null): number {
	if (!value) return 0
	const date = value instanceof Date ? value : new Date(value)
	const ms = date.getTime()
	return Number.isNaN(ms) ? 0 : ms
}

type ShownEvent = { at: string; label: string; detail: string }

/** Collapse repeated field-placed rows, and keep signing apart from later access. */
export function presentCertificateHistory(history: DocumentAccessHistoryEntry[]): {
	signing: ShownEvent[]
	access: ShownEvent[]
} {
	const byTime = (left: { at: string; id?: string }, right: { at: string; id?: string }) =>
		left.at.localeCompare(right.at) || (left.id ?? "").localeCompare(right.id ?? "")
	const placed = new Map<string, DocumentAccessHistoryEntry[]>()
	const signing: DocumentAccessHistoryEntry[] = []
	const access: DocumentAccessHistoryEntry[] = []
	for (const entry of history) {
		if (entry.kind === "access") {
			access.push(entry)
			continue
		}
		if (entry.action === "field_placed") {
			const rows = placed.get(entry.label) ?? []
			rows.push(entry)
			placed.set(entry.label, rows)
			continue
		}
		signing.push(entry)
	}
	const summaries: Array<ShownEvent & { id: string }> = [...placed.entries()].map(
		([label, rows]) => {
			const ordered = [...rows].sort(byTime)
			const first = ordered[0]!
			return {
				at: first.at,
				id: first.id,
				label: rows.length > 1 ? placedSummary(label, rows.length) : label,
				detail: actorDetail(first),
			}
		}
	)
	const signingShown = [
		...summaries,
		...signing.map(entry => ({ ...toShown(entry), id: entry.id })),
	].sort(byTime)
	return {
		signing: signingShown.map(({ at, label, detail }) => ({ at, label, detail })),
		access: access.sort(byTime).map(toShown),
	}
}

/** "Signature field placed" × 3 becomes "Signature fields placed (3 updates)". */
function placedSummary(label: string, count: number) {
	const plural = label.replace(/\bfield placed\b/, "fields placed")
	return `${plural} (${count} updates)`
}

function actorDetail(entry: DocumentAccessHistoryEntry): string {
	const who =
		entry.actor.name || entry.actor.email || (entry.actor.kind === "guest" ? "Guest" : "System")
	const role = entry.actor.role ? ` (${ROLE_LABELS[entry.actor.role] ?? entry.actor.role})` : ""
	return `${who}${role}`
}

function toShown(entry: DocumentAccessHistoryEntry): ShownEvent {
	// T-015: a corrected copy's row carries its reason (party view; the actor is the platform).
	const reason = entry.action === "revision_published" ? entry.detail?.trim() : null
	const detail = actorDetail(entry)
	return { at: entry.at, label: entry.label, detail: reason ? `${detail} - Reason: ${reason}` : detail }
}

class Sheet {
	pages: PDFPage[] = []
	page: PDFPage
	y = 0

	constructor(private readonly pdf: PDFDocument) {
		this.page = this.break()
	}

	break(): PDFPage {
		this.page = this.pdf.addPage([PAGE.width, PAGE.height])
		this.pages.push(this.page)
		this.y = PAGE.height - 32
		return this.page
	}
}

/**
 * Renders the Certificate of Completion for a qsign-sealed document.
 *
 * Unsigned summary. It does not modify the sealed PDF. The same input produces
 * the same bytes: dates come from the caller, and the file id is a hash of them.
 */
export async function renderCertificateOfCompletion(
	input: CertificateOfCompletionInput
): Promise<Uint8Array> {
	const pdf = await PDFDocument.create()
	pdf.setTitle(`Certificate of Completion - ${input.verificationCode}`)
	pdf.setSubject("Document, signatures, activity and SHA-256 fingerprint")
	pdf.setProducer("Notario.PH by Qlegal")
	pdf.setAuthor("Quanby Solutions, Inc.")
	pdf.setCreationDate(input.generatedAt)
	pdf.setModificationDate(input.generatedAt)
	const fileId = createHash("sha256")
		.update(
			[
				input.verificationCode,
				input.sha256,
				input.sealedAt.toISOString(),
				input.generatedAt.toISOString(),
				input.title,
			].join("\n")
		)
		.digest("hex")
	pdf.context.trailerInfo.ID = PDFHexString.of(fileId)

	const face: Face = {
		regular: await pdf.embedFont(StandardFonts.Helvetica),
		bold: await pdf.embedFont(StandardFonts.HelveticaBold),
		mono: await pdf.embedFont(StandardFonts.Courier),
	}
	const assets = loadNotarialAssets()
	const logos = {
		notario: await pdf.embedPng(assets.notarioPhLogo),
		quanby: await pdf.embedPng(assets.quanbyLegalLogo),
	}
	const seal = await pdf.embedPng(assets.supremeCourtSeal)
	const signatures = await embedSignatures(pdf, input.signers)
	const sheet = new Sheet(pdf)

	drawHeader(sheet, face, logos)
	drawSummary(sheet, face, input)
	drawSignatures(sheet, face, orderSigners(input.signers), signatures, seal)
	drawRecord(sheet, face, input)
	drawActivity(sheet, face, input.history)
	drawVerification(sheet, face, input)

	sheet.pages.forEach((item, index) => {
		item.drawText(
			sanitizeWinAnsi(
				`Notario.PH by Qlegal  ·  Quanby Solutions, Inc.  ·  ${input.verificationCode}  ·  Page ${index + 1} of ${sheet.pages.length}`,
				face.regular
			),
			{ x: MARGIN, y: 22, size: 7.5, font: face.regular, color: MUTED }
		)
	})

	return pdf.save({ useObjectStreams: false })
}

function drawHeader(sheet: Sheet, face: Face, logos: { notario: PDFImage; quanby: PDFImage }) {
	// Opaque bounds of the shipped PNGs. Same ink height, so the Quanby mark
	// matches the Notario.PH mark instead of looking shorter inside its canvas.
	const ink = 24
	const notarioH = ink / (147 / 149)
	const quanbyH = ink / (204 / 222)
	const band = Math.max(notarioH, quanbyH)
	const notarioW = (logos.notario.width / logos.notario.height) * notarioH
	const quanbyW = (logos.quanby.width / logos.quanby.height) * quanbyH
	const logoY = sheet.y - band
	sheet.page.drawImage(logos.notario, {
		x: MARGIN,
		y: logoY + (band - notarioH) / 2,
		width: notarioW,
		height: notarioH,
	})
	sheet.page.drawImage(logos.quanby, {
		x: PAGE.width - MARGIN - quanbyW,
		y: logoY + (band - quanbyH) / 2,
		width: quanbyW,
		height: quanbyH,
	})
	sheet.y = logoY - 16
	sheet.page.drawText("Certificate of Completion", {
		x: MARGIN,
		y: sheet.y - 16,
		size: 18,
		font: face.bold,
		color: INK,
	})
	sheet.y -= 32
	sheet.page.drawText("Notario.PH by Qlegal", {
		x: MARGIN,
		y: sheet.y - 10,
		size: 10,
		font: face.regular,
		color: MUTED,
	})
	sheet.y -= 16
	const badge = "SEALED · verify via QR"
	const badgeWidth = face.bold.widthOfTextAtSize(badge, 8) + 16
	sheet.page.drawRectangle({
		x: MARGIN,
		y: sheet.y - 16,
		width: badgeWidth,
		height: 16,
		color: BAND,
		borderColor: ACCENT,
		borderWidth: 0.8,
	})
	sheet.page.drawText(badge, {
		x: MARGIN + 8,
		y: sheet.y - 12,
		size: 8,
		font: face.bold,
		color: ACCENT,
	})
	sheet.y -= 24
	sheet.page.drawLine({
		start: { x: MARGIN, y: sheet.y },
		end: { x: PAGE.width - MARGIN, y: sheet.y },
		thickness: 1,
		color: ACCENT,
	})
	sheet.y -= 16
}

function drawSummary(sheet: Sheet, face: Face, input: CertificateOfCompletionInput) {
	const rows: Array<[string, string, string, string]> = [
		["Status", "Sealed", "Document", input.title],
		["Notarized at", manilaStamp(input.sealedAt), "Notary", input.notary.name],
		[
			"Signer count",
			String(signerCount(input.signers)),
			"Mode",
			input.mode ?? notarizationModeLabel(null),
		],
	]
	const pad = 8
	const col = (PAGE.width - MARGIN * 2) / 2
	const valueWidth = col - pad * 2
	const prepared = rows.map(row => ({
		left: { label: row[0], lines: summaryLines(face, valueWidth, row[1]) },
		right: { label: row[2], lines: summaryLines(face, valueWidth, row[3]) },
	}))
	const rowHeights = prepared.map(row => {
		const extra = Math.max(row.left.lines.length, row.right.lines.length, 1) - 1
		return 22 + extra * 11
	})
	const previous = rowHeights.slice(0, -1).reduce((sum, height) => sum + height, 0)
	const lastExtra = Math.max(0, (rowHeights[rowHeights.length - 1] ?? 22) - 22) / 11
	const height = pad + 7 + previous + 12 + lastExtra * 11 + pad
	if (sheet.y - height < BOTTOM) sheet.break()
	sheet.page.drawRectangle({
		x: MARGIN,
		y: sheet.y - height,
		width: PAGE.width - MARGIN * 2,
		height,
		borderColor: ACCENT,
		borderWidth: 1,
		color: rgb(1, 1, 1),
	})
	let rowY = sheet.y - pad - 7
	prepared.forEach((row, index) => {
		drawPair(sheet.page, face, MARGIN + pad, rowY, valueWidth, row.left.label, row.left.lines)
		drawPair(
			sheet.page,
			face,
			MARGIN + col + pad,
			rowY,
			valueWidth,
			row.right.label,
			row.right.lines
		)
		rowY -= rowHeights[index] ?? 22
	})
	sheet.y -= height + 16
}

function summaryLines(face: Face, width: number, value: string): string[] {
	return wrap(sanitizeWinAnsi(value, face.regular), face.regular, 9, width)
}

function drawPair(
	page: PDFPage,
	face: Face,
	x: number,
	y: number,
	_width: number,
	label: string,
	lines: string[]
) {
	page.drawText(sanitizeWinAnsi(label, face.bold), {
		x,
		y,
		size: 7,
		font: face.bold,
		color: MUTED,
	})
	lines.forEach((line, index) => {
		page.drawText(line, { x, y: y - 12 - index * 11, size: 9, font: face.regular, color: INK })
	})
}

function signerCount(signers: CertificateSignerRow[]) {
	return signers.filter(signer => !isEnp(signer)).length
}

function isEnp(signer: CertificateSignerRow) {
	return signer.role === "enp" || signer.role === "notary"
}

function orderSigners(signers: CertificateSignerRow[]) {
	return [...signers.filter(signer => !isEnp(signer)), ...signers.filter(isEnp)]
}

function drawSignatures(
	sheet: Sheet,
	face: Face,
	signers: CertificateSignerRow[],
	images: Map<CertificateSignerRow, PDFImage | null>,
	seal: PDFImage
) {
	const half = (PAGE.width - MARGIN * 2 - CARD_GAP) / 2
	const full = PAGE.width - MARGIN * 2
	const people = signers.length
		? signers
		: [
				{
					name: NOT_RECORDED,
					role: "principal",
					email: null,
					idVerification: null,
					signingPlace: null,
					signedAt: null,
					signatureImage: null,
				},
			]
	const rows = signatureRows(people)
	let headed = false
	rows.forEach((row, rowIndex) => {
		const width = row.full ? full : half
		const height = row.full
			? notaryCardHeight(face, row.signers[0]!, width)
			: Math.max(...row.signers.map(signer => cardHeight(face, signer, width)))
		const heading = headed ? 0 : 16
		if (sheet.y - (heading + height) < BOTTOM) {
			sheet.break()
			headed = false
		}
		if (!headed) {
			drawSectionLabel(sheet, face, "SIGNATURES", ACCENT)
			headed = true
		}
		if (row.full) {
			drawNotaryCard(
				sheet.page,
				face,
				row.signers[0]!,
				images.get(row.signers[0]!) ?? null,
				seal,
				MARGIN,
				sheet.y,
				width,
				height
			)
		} else {
			row.signers.forEach((signer, index) => {
				drawCard(
					sheet.page,
					face,
					signer,
					images.get(signer) ?? null,
					isEnp(signer) ? seal : null,
					MARGIN + index * (width + CARD_GAP),
					sheet.y,
					width,
					height
				)
			})
		}
		sheet.y -= height + (rowIndex === rows.length - 1 ? 16 : 8)
	})
}

function signatureRows(people: CertificateSignerRow[]) {
	const body = people.filter(signer => !isEnp(signer))
	const notaries = people.filter(isEnp)
	const rows: Array<{ signers: CertificateSignerRow[]; full: boolean }> = []
	for (let index = 0; index < body.length; index += 2) {
		rows.push({ signers: body.slice(index, index + 2), full: false })
	}
	for (let index = 0; index < notaries.length; index += 2) {
		const slice = notaries.slice(index, index + 2)
		rows.push({ signers: slice, full: slice.length === 1 })
	}
	return rows
}

function cardHeight(face: Face, signer: CertificateSignerRow, width: number) {
	const inner = width - 16
	const well = isEnp(signer) ? SEAL_SIZE + 8 : IMAGE_WELL
	return 8 + well + 16 + cardLines(face, signer, inner).height + 8
}

function cardLines(face: Face, signer: CertificateSignerRow, width: number) {
	const specs: Array<{ text: string; font: PDFFont; size: number; color: InkColor }> = [
		{ text: signer.name || NOT_RECORDED, font: face.bold, size: 10, color: INK },
		{
			text: ROLE_LABELS[signer.role] ?? signer.role,
			font: face.bold,
			size: 8,
			color: ACCENT,
		},
		{ text: signer.email ?? NOT_RECORDED, font: face.regular, size: 8, color: MUTED },
		{
			text: `ID verification: ${signer.idVerification ?? NOT_RECORDED}`,
			font: face.regular,
			size: 8,
			color: INK,
		},
		{
			text: `Signed at: ${signer.signedAt ? manilaStamp(signer.signedAt) : NOT_RECORDED}`,
			font: face.regular,
			size: 8,
			color: INK,
		},
		{
			text: signer.signingPlace ?? `${SESSION_LOCATION_LABEL}: ${NOT_RECORDED}`,
			font: face.regular,
			size: 8,
			color: INK,
		},
	]
	if (isEnp(signer)) {
		specs.push({
			text: `Commission / NPN: ${signer.commissionNumber ?? NOT_RECORDED}`,
			font: face.regular,
			size: 8,
			color: INK,
		})
		if (signer.rollNumber) {
			specs.push({
				text: `Roll: ${signer.rollNumber}`,
				font: face.regular,
				size: 8,
				color: INK,
			})
		}
	}
	const lines = specs.flatMap(spec =>
		wrap(sanitizeWinAnsi(spec.text, spec.font), spec.font, spec.size, width).map(text => ({
			...spec,
			text,
		}))
	)
	const height = lines.reduce((sum, line) => sum + line.size + 3, 0)
	return { lines, height }
}

function drawCard(
	page: PDFPage,
	face: Face,
	signer: CertificateSignerRow,
	image: PDFImage | null,
	seal: PDFImage | null,
	x: number,
	top: number,
	width: number,
	height: number
) {
	page.drawRectangle({
		x,
		y: top - height,
		width,
		height,
		borderColor: RULE,
		borderWidth: 0.8,
		color: rgb(1, 1, 1),
	})
	page.drawRectangle({
		x,
		y: top - height,
		width: 3,
		height,
		color: ACCENT,
	})
	const wellH = isEnp(signer) ? SEAL_SIZE + 8 : IMAGE_WELL
	const wellX = x + 8
	const wellY = top - 8 - wellH
	const wellW = width - 16
	drawWell(page, face, image, seal, wellX, wellY, wellW, wellH)
	let cursor = wellY - 14
	for (const line of cardLines(face, signer, wellW).lines) {
		page.drawText(line.text, {
			x: wellX,
			y: cursor,
			size: line.size,
			font: line.font,
			color: line.color,
		})
		cursor -= line.size + 3
	}
}

function notaryCardHeight(face: Face, signer: CertificateSignerRow, width: number) {
	const wellW = Math.min(280, width * 0.46)
	const textH = cardLines(face, signer, width - 24 - wellW).height
	return 16 + Math.max(SEAL_SIZE + 16, textH)
}

function drawNotaryCard(
	page: PDFPage,
	face: Face,
	signer: CertificateSignerRow,
	image: PDFImage | null,
	seal: PDFImage,
	x: number,
	top: number,
	width: number,
	height: number
) {
	page.drawRectangle({
		x,
		y: top - height,
		width,
		height,
		borderColor: RULE,
		borderWidth: 0.8,
		color: rgb(1, 1, 1),
	})
	page.drawRectangle({ x, y: top - height, width: 3, height, color: ACCENT })
	const wellW = Math.min(280, width * 0.46)
	const wellH = SEAL_SIZE + 16
	const lines = cardLines(face, signer, width - 24 - wellW)
	const block = Math.max(wellH, lines.height)
	const wellY = top - 8 - (block - wellH) / 2 - wellH
	drawWell(page, face, image, seal, x + 8, wellY, wellW, wellH)
	let cursor = top - 8 - (block - lines.height) / 2 - 10
	for (const line of lines.lines) {
		page.drawText(line.text, {
			x: x + 16 + wellW,
			y: cursor,
			size: line.size,
			font: line.font,
			color: line.color,
		})
		cursor -= line.size + 3
	}
}

function drawWell(
	page: PDFPage,
	face: Face,
	image: PDFImage | null,
	seal: PDFImage | null,
	x: number,
	y: number,
	width: number,
	height: number
) {
	page.drawRectangle({
		x,
		y,
		width,
		height,
		color: BAND,
		borderColor: RULE,
		borderWidth: 0.4,
	})
	const pad = 8
	const sealW = seal ? SEAL_SIZE : 0
	const gap = seal ? 8 : 0
	const areaW = Math.max(24, width - pad * 2 - sealW - gap)
	const areaH = Math.max(16, height - pad * 2 - 8)
	const areaX = x + pad
	const areaBottom = y + pad + 8
	if (image) {
		const fitted = fit(image, areaW, areaH)
		page.drawImage(image, {
			x: areaX + (areaW - fitted.width) / 2,
			y: areaBottom + (areaH - fitted.height) / 2,
			width: fitted.width,
			height: fitted.height,
		})
	} else {
		const lines = wrap(SIGNATURE_ON_FILE, face.regular, 7.5, areaW)
		let textY = y + height / 2 + ((lines.length - 1) * 9) / 2 - 4
		for (const line of lines) {
			const lineW = face.regular.widthOfTextAtSize(line, 7.5)
			page.drawText(line, {
				x: areaX + Math.max(0, (areaW - lineW) / 2),
				y: textY,
				size: 7.5,
				font: face.regular,
				color: MUTED,
			})
			textY -= 9
		}
	}
	const lineW = Math.min(areaW, Math.max(72, areaW * 0.72))
	const lineX = areaX + (areaW - lineW) / 2
	page.drawLine({
		start: { x: lineX, y: y + 6 },
		end: { x: lineX + lineW, y: y + 6 },
		thickness: 0.6,
		color: MUTED,
	})
	if (seal) {
		const fitted = fit(seal, SEAL_SIZE, SEAL_SIZE)
		page.drawImage(seal, {
			x: x + width - pad - fitted.width,
			y: y + (height - fitted.height) / 2,
			width: fitted.width,
			height: fitted.height,
		})
	}
}

function fit(image: PDFImage, maxWidth: number, maxHeight: number) {
	const scale = Math.min(maxWidth / image.width, maxHeight / image.height)
	return { width: image.width * scale, height: image.height * scale }
}

function drawRecord(sheet: Sheet, face: Face, input: CertificateOfCompletionInput) {
	const pairs: Array<[string, string, PDFFont]> = [
		["Notarial book entry", input.enbEntryNumber ?? NOT_RECORDED, face.regular],
		["Page count", input.pageCount === null ? NOT_RECORDED : String(input.pageCount), face.regular],
		["eDST payment ref", input.edstPaymentRef ?? NOT_RECORDED, face.regular],
		["Commission", input.notary.commissionNumber ?? NOT_RECORDED, face.regular],
		[
			"Signing certificate issuer",
			displayDistinguishedName(input.signingCertificate?.issuer ?? NOT_RECORDED),
			face.regular,
		],
		["Signing certificate serial", input.signingCertificate?.serial ?? NOT_RECORDED, face.mono],
	]
	const col = (PAGE.width - MARGIN * 2) / 2
	const prepared = pairs.map(([label, value, font]) => ({
		label,
		lines: wrap(sanitizeWinAnsi(value, font), font, 9, col - 16),
		font,
	}))
	const rowHeights: number[] = []
	for (let index = 0; index < prepared.length; index += 2) {
		const lines = Math.max(prepared[index]!.lines.length, prepared[index + 1]?.lines.length ?? 1)
		rowHeights.push(12 + lines * 11)
	}
	const block = 16 + rowHeights.reduce((sum, height) => sum + height, 0)
	if (sheet.y - block < BOTTOM) sheet.break()
	drawSectionLabel(sheet, face, "DOCUMENT AND RECORD", ACCENT)
	let rowTop = sheet.y
	for (let index = 0; index < prepared.length; index += 2) {
		const height = rowHeights[index / 2]!
		const left = prepared[index]!
		const right = prepared[index + 1]
		drawRecordCell(sheet.page, face, MARGIN, rowTop, left)
		if (right) drawRecordCell(sheet.page, face, MARGIN + col, rowTop, right)
		rowTop -= height
	}
	sheet.y = rowTop - 16
}

function drawRecordCell(
	page: PDFPage,
	face: Face,
	x: number,
	top: number,
	cell: { label: string; lines: string[]; font: PDFFont }
) {
	page.drawText(cell.label, { x, y: top - 8, size: 7, font: face.bold, color: MUTED })
	let y = top - 20
	for (const line of cell.lines) {
		page.drawText(line, { x, y, size: 9, font: cell.font, color: INK })
		y -= 12
	}
}

function drawActivity(sheet: Sheet, face: Face, history: DocumentAccessHistoryEntry[]) {
	const shown = presentCertificateHistory(history)
	drawTimeline(sheet, face, "SIGNING", shown.signing, false)
	drawTimeline(sheet, face, "ACCESS AFTER SEALING", shown.access, true)
}

function drawTimeline(
	sheet: Sheet,
	face: Face,
	title: string,
	rows: ShownEvent[],
	secondary: boolean
) {
	const columns = [168, 190, PAGE.width - MARGIN * 2 - 168 - 190]
	const heading = 34
	const sample = rows[0]
	const firstRow = sample ? timelineHeight(face, sample, columns) : 16
	if (sheet.y - (heading + firstRow) < BOTTOM) sheet.break()
	drawSectionLabel(sheet, face, title, secondary ? MUTED : ACCENT)
	const paintHead = () => {
		sheet.page.drawRectangle({
			x: MARGIN,
			y: sheet.y - 14,
			width: PAGE.width - MARGIN * 2,
			height: 14,
			color: secondary ? SOFT : BAND,
		})
		const labels = ["Time", "Event", "Actor"]
		let x = MARGIN + 4
		labels.forEach((label, index) => {
			sheet.page.drawText(label, {
				x,
				y: sheet.y - 10,
				size: 7,
				font: face.bold,
				color: secondary ? MUTED : ACCENT,
			})
			x += columns[index]!
		})
		sheet.y -= 18
	}
	paintHead()
	if (rows.length === 0) {
		drawWrapped(sheet, face, "None recorded.", 9, face.regular, MUTED, PAGE.width - MARGIN * 2)
		sheet.y -= 6
		return
	}
	for (const row of rows) {
		const height = timelineHeight(face, row, columns)
		if (sheet.y - height < BOTTOM) {
			sheet.break()
			drawSectionLabel(sheet, face, title, secondary ? MUTED : ACCENT)
			paintHead()
		}
		const cells = [manilaStamp(row.at), row.label, row.detail]
		let x = MARGIN + 4
		cells.forEach((cell, index) => {
			const lines = wrap(sanitizeWinAnsi(cell, face.regular), face.regular, 8, columns[index]! - 8)
			lines.forEach((line, lineIndex) => {
				sheet.page.drawText(line, {
					x,
					y: sheet.y - 10 - lineIndex * 10,
					size: 8,
					font: face.regular,
					color: secondary ? MUTED : INK,
				})
			})
			x += columns[index]!
		})
		sheet.y -= height
		sheet.page.drawLine({
			start: { x: MARGIN, y: sheet.y },
			end: { x: PAGE.width - MARGIN, y: sheet.y },
			thickness: 0.3,
			color: RULE,
		})
	}
	sheet.y -= 8
}

function timelineHeight(face: Face, row: ShownEvent, columns: number[]) {
	const cells = [manilaStamp(row.at), row.label, row.detail]
	const lines = Math.max(
		...cells.map(
			(cell, index) =>
				wrap(sanitizeWinAnsi(cell, face.regular), face.regular, 8, columns[index]! - 8).length
		)
	)
	return lines * 10 + 4
}

function drawVerification(sheet: Sheet, face: Face, input: CertificateOfCompletionInput) {
	const qr = 64
	const textX = MARGIN + 16 + qr + 16
	const textW = PAGE.width - MARGIN - 24 - textX
	const blocks = [
		{ text: "Verification code", font: face.bold, size: 7, color: MUTED },
		{ text: input.verificationCode, font: face.bold, size: 11, color: INK },
		{ text: "Verify URL", font: face.bold, size: 7, color: MUTED },
		{ text: input.verifyUrl, font: face.regular, size: 8, color: INK },
		{ text: "SHA-256 fingerprint", font: face.bold, size: 7, color: MUTED },
		{ text: input.sha256, font: face.mono, size: 7.5, color: INK },
	]
	const fullWidth = PAGE.width - MARGIN * 2 - 32
	const notes = [
		...wrap(sanitizeWinAnsi(FINGERPRINT_EXPLANATION, face.regular), face.regular, 8, fullWidth).map(
			text => ({ text, font: face.regular, size: 8, color: MUTED })
		),
		...wrap(sanitizeWinAnsi(SCAN_EXPLANATION, face.regular), face.regular, 8, fullWidth).map(
			text => ({
				text,
				font: face.regular,
				size: 8,
				color: INK,
			})
		),
	]
	const lines = blocks.flatMap(block =>
		wrap(sanitizeWinAnsi(block.text, block.font), block.font, block.size, textW).map(text => ({
			...block,
			text,
		}))
	)
	const textHeight = lines.reduce((sum, line) => sum + line.size + 4, 0)
	const notesHeight = notes.reduce((sum, line) => sum + line.size + 4, 0)
	const qrBlock = qr + 14
	const upper = Math.max(qrBlock, textHeight)
	const pad = 12
	const height = pad + upper + 8 + notesHeight + pad
	const heading = 16
	if (sheet.y - (heading + height) < BOTTOM) sheet.break()
	drawSectionLabel(sheet, face, "VERIFICATION", ACCENT)
	const top = sheet.y
	sheet.page.drawRectangle({
		x: MARGIN,
		y: top - height,
		width: PAGE.width - MARGIN * 2,
		height,
		borderColor: ACCENT,
		borderWidth: 1,
		color: rgb(1, 1, 1),
	})
	const qrY = top - pad - (upper - qrBlock) / 2 - qr
	drawLinkedQrCode(sheet.page, input.verifyUrl, { x: MARGIN + pad, y: qrY, size: qr })
	const caption = "Scan to verify"
	const captionW = face.bold.widthOfTextAtSize(caption, 8)
	sheet.page.drawText(caption, {
		x: MARGIN + pad + (qr - captionW) / 2,
		y: qrY - 12,
		size: 8,
		font: face.bold,
		color: ACCENT,
	})
	let y = top - pad - (upper - textHeight) / 2 - lines[0]!.size
	for (const line of lines) {
		sheet.page.drawText(line.text, {
			x: textX,
			y,
			size: line.size,
			font: line.font,
			color: line.color,
		})
		y -= line.size + 4
	}
	let noteY = top - pad - upper - 8 - notes[0]!.size
	for (const note of notes) {
		sheet.page.drawText(note.text, {
			x: MARGIN + pad,
			y: noteY,
			size: note.size,
			font: note.font,
			color: note.color,
		})
		noteY -= note.size + 4
	}
	sheet.y = top - height - 16
}

function drawSectionLabel(sheet: Sheet, face: Face, label: string, color: InkColor) {
	sheet.page.drawText(label, { x: MARGIN, y: sheet.y - 8, size: 8, font: face.bold, color })
	sheet.y -= 16
}

function drawWrapped(
	sheet: Sheet,
	face: Face,
	value: string,
	size: number,
	font: PDFFont,
	color: InkColor,
	width: number
) {
	for (const line of wrap(sanitizeWinAnsi(value, font), font, size, width)) {
		if (sheet.y - (size + 4) < BOTTOM) sheet.break()
		sheet.page.drawText(line, { x: MARGIN, y: sheet.y - size, size, font, color })
		sheet.y -= size + 3
	}
}

async function embedSignatures(pdf: PDFDocument, signers: CertificateSignerRow[]) {
	const images = new Map<CertificateSignerRow, PDFImage | null>()
	for (const signer of signers) {
		const decoded = signer.signatureImage ? decodeSignatureImageValue(signer.signatureImage) : null
		if (!decoded?.ok) {
			images.set(signer, null)
			continue
		}
		try {
			const image =
				decoded.image.mimeType === "image/png"
					? await pdf.embedPng(decoded.image.bytes)
					: await pdf.embedJpg(decoded.image.bytes)
			images.set(signer, image)
		} catch {
			images.set(signer, null)
		}
	}
	return images
}

/** Greedy word wrap; a single overlong token (a hash, a URL) is broken by width. */
function wrap(text: string, font: PDFFont, size: number, width: number): string[] {
	const lines: string[] = []
	let line = ""
	const push = (word: string) => {
		let rest = word
		while (font.widthOfTextAtSize(rest, size) > width && rest.length > 1) {
			let cut = rest.length - 1
			while (cut > 1 && font.widthOfTextAtSize(rest.slice(0, cut), size) > width) cut -= 1
			lines.push(rest.slice(0, cut))
			rest = rest.slice(cut)
		}
		line = rest
	}
	for (const word of text.split(/\s+/).filter(Boolean)) {
		const candidate = line ? `${line} ${word}` : word
		if (font.widthOfTextAtSize(candidate, size) <= width) {
			line = candidate
			continue
		}
		if (line) lines.push(line)
		push(word)
	}
	if (line) lines.push(line)
	return lines.length ? lines : [""]
}
