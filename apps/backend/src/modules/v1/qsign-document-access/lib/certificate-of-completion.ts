import { PDFDocument, rgb, StandardFonts, type PDFFont, type PDFPage } from "pdf-lib"

import type { DocumentAccessHistoryEntry, DocumentAccessUser } from "@repo/contracts"
import { drawLinkedQrCode, sanitizeWinAnsi } from "@repo/notarial-pdf"

export type CertificateOfCompletionInput = {
	title: string
	verificationCode: string
	verifyUrl: string
	sha256: string
	sealedAt: Date
	enbEntryNumber: string | null
	notary: { name: string; rollNumber: string | null; commissionNumber: string | null }
	users: DocumentAccessUser[]
	history: DocumentAccessHistoryEntry[]
	generatedAt: Date
}

const PAGE = { width: 595.28, height: 841.89 }
const MARGIN = 48
const INK = rgb(0.08, 0.09, 0.11)
const MUTED = rgb(0.42, 0.45, 0.5)
const RULE = rgb(0.85, 0.87, 0.89)
const ACCENT = rgb(0.09, 0.47, 0.33)
const QR_SIZE = 84

const ROLE_LABELS: Record<string, string> = {
	principal: "Principal",
	witness: "Witness",
	enp: "ENP",
	guest: "Guest",
}

/** Philippine time, which is what the notarial record itself uses. */
function manila(at: Date | string): string {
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

type Cursor = { page: PDFPage; y: number }

/**
 * Renders the Certificate of Completion for a qsign-sealed document.
 *
 * A separate, unsigned summary: it never touches the sealed PDF. It lists the document,
 * its fingerprint, every signer and the ENP, and the full activity history including
 * every open and view, and links back to the verification page.
 */
export async function renderCertificateOfCompletion(
	input: CertificateOfCompletionInput
): Promise<Uint8Array> {
	const pdf = await PDFDocument.create()
	pdf.setTitle(`Certificate of Completion — ${input.verificationCode}`)
	pdf.setSubject("Document, signers, activity and SHA-256 fingerprint")
	pdf.setProducer("Notario.PH by Qlegal")
	const font = await pdf.embedFont(StandardFonts.Helvetica)
	const bold = await pdf.embedFont(StandardFonts.HelveticaBold)
	const mono = await pdf.embedFont(StandardFonts.Courier)

	const newPage = (): Cursor => ({
		page: pdf.addPage([PAGE.width, PAGE.height]),
		y: PAGE.height - MARGIN,
	})
	let cursor = newPage()

	const ensure = (height: number) => {
		if (cursor.y - height < MARGIN + 24) cursor = newPage()
	}
	const write = (
		text: string,
		options: { size?: number; face?: PDFFont; color?: ReturnType<typeof rgb>; x?: number } = {}
	) => {
		const face = options.face ?? font
		const size = options.size ?? 10
		const width = PAGE.width - MARGIN - (options.x ?? MARGIN)
		for (const line of wrap(sanitizeWinAnsi(text, face), face, size, width)) {
			ensure(size + 4)
			cursor.page.drawText(line, {
				x: options.x ?? MARGIN,
				y: cursor.y - size,
				size,
				font: face,
				color: options.color ?? INK,
			})
			cursor.y -= size + 4
		}
	}
	const gap = (points: number) => {
		cursor.y -= points
	}
	const rule = () => {
		ensure(10)
		cursor.page.drawLine({
			start: { x: MARGIN, y: cursor.y - 4 },
			end: { x: PAGE.width - MARGIN, y: cursor.y - 4 },
			thickness: 0.6,
			color: RULE,
		})
		cursor.y -= 12
	}
	const heading = (text: string) => {
		gap(8)
		ensure(40)
		write(text.toUpperCase(), { size: 8.5, face: bold, color: MUTED })
		rule()
	}
	const field = (label: string, value: string, face: PDFFont = font) => {
		ensure(28)
		write(label, { size: 8, face: bold, color: MUTED })
		write(value, { size: 10, face })
		gap(4)
	}

	// Header and QR back to the verification page.
	const qrTop = cursor.y
	drawLinkedQrCode(cursor.page, input.verifyUrl, {
		x: PAGE.width - MARGIN - QR_SIZE,
		y: qrTop - QR_SIZE,
		size: QR_SIZE,
	})
	write("Certificate of Completion", { size: 20, face: bold })
	write("Notario.PH by Qlegal — electronic notarization record", { size: 10, color: MUTED })
	gap(6)
	write("SEALED · VERIFIED", { size: 9, face: bold, color: ACCENT })
	cursor.y = Math.min(cursor.y, qrTop - QR_SIZE - 8)

	heading("Document")
	field("Title", input.title)
	field("Verification code", input.verificationCode)
	field("Verification page", input.verifyUrl)
	field("Sealed", manila(input.sealedAt))
	if (input.enbEntryNumber) field("Notarial book entry", input.enbEntryNumber)
	field("SHA-256 fingerprint", input.sha256, mono)

	heading("Notary")
	field("Electronic Notary Public", input.notary.name)
	if (input.notary.rollNumber) field("Roll number", input.notary.rollNumber)
	if (input.notary.commissionNumber) field("Commission number", input.notary.commissionNumber)

	heading("Signers")
	for (const user of input.users) {
		ensure(30)
		write(`${user.name} — ${ROLE_LABELS[user.role] ?? user.role}`, { size: 10, face: bold })
		write(
			[
				user.email,
				user.signed && user.signedAt ? `Signed ${manila(user.signedAt)}` : "Not signed",
			]
				.filter(Boolean)
				.join("  ·  "),
			{ size: 9, color: MUTED }
		)
		gap(4)
	}

	heading(`Activity (${input.history.length})`)
	for (const entry of [...input.history].reverse()) {
		ensure(30)
		const who =
			entry.actor.name || entry.actor.email || (entry.actor.kind === "guest" ? "Guest" : "System")
		const role = entry.actor.role ? ` (${ROLE_LABELS[entry.actor.role] ?? entry.actor.role})` : ""
		write(`${manila(entry.at)}  ${entry.label}`, { size: 9, face: bold })
		write(
			[`${who}${role}`, entry.ipAddress ? `IP ${entry.ipAddress}` : null, entry.location]
				.filter(Boolean)
				.join("  ·  "),
			{ size: 8.5, color: MUTED, x: MARGIN + 10 }
		)
		gap(2)
	}

	const pages = pdf.getPages()
	pages.forEach((page, index) => {
		const footer = sanitizeWinAnsi(
			`${input.verificationCode}  ·  Generated ${manila(input.generatedAt)}  ·  Page ${index + 1} of ${pages.length}`,
			font
		)
		page.drawText(footer, { x: MARGIN, y: MARGIN - 20, size: 7.5, font, color: MUTED })
	})

	return pdf.save()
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
