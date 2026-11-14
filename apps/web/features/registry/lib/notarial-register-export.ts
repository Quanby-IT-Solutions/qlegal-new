import {
	enbFacilityNameForBrand,
	enpRemarksForNotarialBook,
	formatPartyGovernmentIdEvidence,
	manilaBookYearKey,
	NOTARIAL_BOOK_ADDRESS_MISSING,
	NOTARIAL_BOOK_PARTIES_IN_PHILIPPINES,
	notarialBookDocumentStatusLines,
	resolvePartyGovernmentId,
	type EnbAccessRequest,
	type UserProfile,
} from "@repo/contracts"

import { brand } from "@/core/brand/brand"

import { displayEntryNumber, type RegistryAct } from "./fixtures"
import { formatRegistryBookFee } from "./format-registry-fees-charged"
import { scNotarialActLabel, scNotarizationMode } from "./sc-notarial-act-labels"

export { formatScEntryNo } from "./sc-entry-number"

const ENF_NAME = brand.name
const ENF_ACCREDITATION_PLACEHOLDER = "—"
const FACILITY_NAME = enbFacilityNameForBrand(brand.id)

/** Columns of the SC Electronic Notary Services notarial register template. */
export const NOTARIAL_REGISTER_COLUMN_COUNT = 16

export type NotarialRegisterExportContext = {
	profile: UserProfile
	/** Site origin for absolute image URLs (required when HTML is opened via blob: URL). */
	assetOrigin: string
	/** Optional ENF accreditation number when configured for the deployment. */
	enfAccreditationNo?: string
	/** Saved ENP ledger signature (PNG data URL) for the certification box. */
	enpSignatureImageData?: string | null
	/** When false, the opened book stays on screen instead of jumping to print. */
	autoPrint?: boolean
	/**
	 * Selected monthly book (`YYYY-MM`). Drives PAGE/BOOK/MONTH/YEAR header boxes —
	 * required when the book has no rows yet so the header does not fall back to today.
	 */
	bookYearKey?: string | null
}

const REGISTER_ASSET_PATHS = {
	scSeal: "/registry/supreme-court-seal.png",
	ensSeal: "/registry/ens-seal.png",
	enfLogo: "/registry/notarioph-ledger-logo.png",
	quanbyLogo: "/registry/quanby-legal-logo.png",
} as const

/** Bump when seal/logo assets change so blob/print HTML does not keep stale images. */
const REGISTER_ASSET_VERSION = "6"

function registerAssetUrl(origin: string, path: string): string {
	const base = origin.replace(/\/$/, "")
	return `${base}${path}?v=${REGISTER_ASSET_VERSION}`
}

function escapeHtml(value: string): string {
	return value
		.replace(/&/g, "&amp;")
		.replace(/</g, "&lt;")
		.replace(/>/g, "&gt;")
		.replace(/"/g, "&quot;")
}

function formatEnpDisplayName(profile: UserProfile): string {
	const prefix = profile.namePrefix?.trim()
	const name = profile.name.trim()
	// The profile name can already carry the honorific ("Atty. Elena Reyes").
	if (!prefix || name.toLowerCase().startsWith(prefix.toLowerCase())) return name
	return `${prefix} ${name}`
}

function formatCommissionDate(iso: string | null | undefined): string {
	if (!iso?.trim()) return "—"
	const d = new Date(iso)
	if (Number.isNaN(d.getTime())) return iso
	return d.toLocaleDateString("en-PH", {
		timeZone: "Asia/Manila",
		day: "2-digit",
		month: "long",
		year: "numeric",
	})
}

function formatShortDateTime(iso: string): string {
	const d = new Date(iso)
	if (Number.isNaN(d.getTime())) return iso
	return d.toLocaleString("en-PH", {
		timeZone: "Asia/Manila",
		day: "2-digit",
		month: "short",
		year: "numeric",
		hour: "2-digit",
		minute: "2-digit",
	})
}

type Cell = { html: string; tone: "auto" | "manual" }

const auto = (html: string): Cell => ({ html, tone: "auto" })
const manual = (html: string): Cell => ({ html, tone: "manual" })

function text(value: string): string {
	return escapeHtml(value)
}

function bulletList(items: string[]): string {
	if (items.length === 0) return ""
	return `<ul>${items.map(i => `<li>${escapeHtml(i)}</li>`).join("")}</ul>`
}

function lines(items: string[]): string {
	return items.map(escapeHtml).join("<br />")
}

const EMPTY = text("—")

/** Name, that party's own address, and competent evidence of identity. */
function partyBlocks(
	act: RegistryAct,
	names: string[],
	role: "principal" | "witness",
	addresses: Array<string | null>
): string {
	const parties = names
		.map((raw, index) => ({
			name: raw.trim(),
			address:
				addresses[index]?.trim() || (role === "principal" ? NOTARIAL_BOOK_ADDRESS_MISSING : "—"),
		}))
		.filter(party => party.name)
	if (parties.length === 0) return EMPTY
	return parties
		.map(party => {
			const evidence = formatPartyGovernmentIdEvidence(
				resolvePartyGovernmentId(
					act.partyIdentityEvidence,
					party.name,
					role,
					parties.map(p => p.name)
				)
			)
			return `<div class="party">${lines([party.name, party.address])}<div class="evidence">${text(evidence)}</div></div>`
		})
		.join("")
}

function signatureImageSrc(data: string | null | undefined): string | null {
	const value = data?.trim()
	if (!value) return null
	if (value.startsWith("data:image/")) return value
	return `data:image/png;base64,${value}`
}

function signatureCell(
	act: RegistryAct,
	role: "principal" | "witness",
	partyCount: number
): string {
	const signatures = (act.principalEnbSignatures ?? []).filter(
		s => (s.signerRole ?? "principal") === role
	)
	if (signatures.length === 0) {
		if (partyCount === 0) return EMPTY
		return act.completionStatus === "completed"
			? text("[digital signature on the notarized electronic document]")
			: text("[pending signature]")
	}
	return signatures
		.map(sig => {
			const src = signatureImageSrc(sig.signatureImageData)
			const image = src ? `<img class="sig-img" src="${escapeHtml(src)}" alt="" />` : ""
			return `<div class="sig">${image}<div>${text(sig.signerName)}</div><div class="muted">${text(
				formatShortDateTime(sig.signedAt)
			)}</div></div>`
		})
		.join("")
}

function accessRequestKind(req: EnbAccessRequest): string {
	if (req.certifiedTrueCopy) return "Reproduction (certified true copy)"
	return req.requestType === "copy" ? "Reproduction" : "Inspection"
}

function notarialActCell(act: RegistryAct): string {
	const parts = [`<em>Notarial Act</em>${bulletList([scNotarialActLabel(act.actType)])}`]
	const requests = act.enbAccessRequests ?? []
	if (requests.length > 0) {
		const kinds = Array.from(new Set(requests.map(accessRequestKind)))
		parts.push(`<em>Notarial Request</em>${bulletList(kinds)}`)
	}
	return parts.join("")
}

function dateTimeCell(iso: string): string {
	const d = new Date(iso)
	if (Number.isNaN(d.getTime())) return text(iso)
	const date = d.toLocaleDateString("en-GB", {
		timeZone: "Asia/Manila",
		day: "2-digit",
		month: "long",
		year: "numeric",
	})
	const time = d.toLocaleTimeString("en-GB", {
		timeZone: "Asia/Manila",
		hour: "2-digit",
		minute: "2-digit",
		hour12: false,
	})
	return `${text(date)}<br /><br />${text(time)}`
}

/** Signing line under the document title. Live and unknown modes both read "For Signature". */
export function documentSigningStatusLabel(act: Pick<RegistryAct, "signingMode">): string {
	return notarialBookDocumentStatusLines({ signingMode: act.signingMode })[0]!
}

/** Title, then status; pre-signed entries add the signing date and place captured at upload (BUG-024). */
function documentDescriptionCell(act: RegistryAct): string {
	const title = act.documentTitle.trim()
	const [status, ...details] = notarialBookDocumentStatusLines(act)
	const statusHtml =
		details.length === 0
			? text(status!)
			: `${text(status!)}<div class="muted">${lines(details)}</div>`
	if (!title) return statusHtml
	return `${text(title)}<br />${statusHtml}`
}

/** Mid-session placeholder. A cancelled session keeps the reason recorded on the appointment. */
const MID_SESSION_INCOMPLETE_REASON = "Awaiting end of notarization session"

/** Status column paired with ENP remarks: notarized, void, cancelled, or not completed. */
function notarialBookStatusLabel(act: RegistryAct): string {
	if (act.completionStatus === "void") return "void"
	if (act.completionStatus === "completed") return "notarized"
	if (act.appointmentStatus === "cancelled") return "cancelled"
	if (act.completionStatus === "incomplete") return "not completed"
	return "notarized"
}

function recordedBookReason(...parts: Array<string | null | undefined>): string {
	for (const part of parts) {
		const value = part?.trim() ?? ""
		if (!value || value === MID_SESSION_INCOMPLETE_REASON) continue
		return value
	}
	return ""
}

/** Status reason for ENP's Remarks. A notarized act has none; a blank cell then shows Completed. */
function notarialBookRemarks(act: RegistryAct): string {
	const status = notarialBookStatusLabel(act)
	if (status === "notarized") return ""
	if (status === "void") return recordedBookReason(act.voidReason, act.voidRequestReason)
	if (status === "cancelled") {
		return recordedBookReason(
			act.appointmentCancelReason,
			act.incompleteReason,
			act.incompleteCircumstances
		)
	}
	const reason = recordedBookReason(act.incompleteReason)
	const circumstances = recordedBookReason(act.incompleteCircumstances)
	if (reason && circumstances) return `${reason}. ${circumstances}`
	return reason || circumstances
}

function resolveFeeColumn(act: RegistryAct): string {
	return formatRegistryBookFee(act)
}

function partySigningPlace(act: RegistryAct): string {
	const places: string[] = []
	const seen = new Set<string>()
	for (const raw of act.partySigningLocations ?? []) {
		const place = raw.trim()
		if (!place || seen.has(place)) continue
		seen.add(place)
		places.push(place)
	}
	return places.join("; ")
}

/** Book/page text and the empty dash are not a place of signing. */
function listedLocation(act: RegistryAct): string {
	const listed = act.location?.trim() ?? ""
	if (!listed || listed === "—") return ""
	if (listed.startsWith("Book ")) return ""
	// The detail view's fallbacks are not a recorded place of signing: the statement is printed
	// separately, and the appointment's own address is not the lobby-verified location.
	if (listed === NOTARIAL_BOOK_PARTIES_IN_PHILIPPINES) return ""
	if (listed === act.appointmentLocation?.trim() && !act.notarizationLocation?.trim()) return ""
	return listed
}

function locationCell(act: RegistryAct): string {
	const geolocation =
		act.notarizationLocation?.trim() || listedLocation(act) || partySigningPlace(act) || ""
	const abroad = /embassy|consular|honorary consul|extraterritorial/i.test(geolocation)
	const items = abroad
		? [`Party is abroad (${geolocation})`]
		: ["All parties are within the Philippines", ...(geolocation ? [geolocation] : [])]
	return bulletList(items)
}

function remarksCell(act: RegistryAct): string {
	const note = notarialBookRemarks(act)
	const zeroFeeRemark = act.fee === 0 ? act.feeRemarks?.trim() || "" : ""
	const parts = [note, zeroFeeRemark].filter(Boolean)
	const status = notarialBookStatusLabel(act)
	const explicit = act.feeRemarks?.trim() || ""
	// A notarized row with no status reason still keeps an explicit ENP note.
	const remark = parts.length > 0 ? parts.join("\n") : status === "notarized" ? explicit : ""
	const resolved = enpRemarksForNotarialBook({
		status,
		remark,
		empty: "—",
	})
	if (resolved === "—") return EMPTY
	if (parts.length > 1) return parts.map(part => lines(part.split("\n"))).join("<br />")
	return lines(resolved.split("\n"))
}

/** SC notarial registry ID from consolidated create; stub and missing IDs are not real SC records. */
function resolveNrid(act: RegistryAct): string | null {
	const nrid = act.nrid?.trim() ?? ""
	if (!nrid || nrid === "—" || nrid.startsWith("NRID-STUB-")) return null
	return nrid
}

/** SC template: ENF No.-ENP No., then the entry number and the SC-issued NRID. */
function documentReferenceCell(act: RegistryAct, profile: UserProfile, nfn: string | null): string {
	const npn = profile.commissionNumber?.trim() || "—"
	const reference = [nfn, npn].filter(Boolean).join("-")
	const nrid = resolveNrid(act)
	return `<div>${text(reference)}</div><div class="nrid"><strong>Entry No.:</strong> ${text(
		displayEntryNumber(act)
	)}</div><div class="nrid"><strong>NRID:</strong> ${text(nrid ?? "Not yet synced")}</div>`
}

function purposeCell(act: RegistryAct): string {
	const chunks: string[] = []
	const upload = act.purposeOfNotarization?.trim()
	if (upload) chunks.push(`<div class="req">${text(upload)}</div>`)
	for (const req of act.enbAccessRequests ?? []) {
		chunks.push(
			`<div class="req">${text(req.enbComplianceForm?.purposeOfRequest?.trim() || req.lawfulPurpose)}</div>`
		)
	}
	return chunks.length === 0 ? EMPTY : chunks.join("")
}

/** "19 Jan 2020" in the notarial book (Philippine date). */
function documentInfoDate(iso: string): string {
	const d = new Date(iso)
	if (Number.isNaN(d.getTime())) return iso
	return new Intl.DateTimeFormat("en-GB", {
		timeZone: "Asia/Manila",
		day: "numeric",
		month: "short",
		year: "numeric",
	})
		.format(d)
		.replace(/,/g, "")
}

function electronicDocumentType(title: string): string {
	const cleaned = title
		.trim()
		.replace(/\.pdf$/i, "")
		.trim()
	return cleaned || "—"
}

function splitPartyNames(value: string | null | undefined): string[] {
	return (value ?? "")
		.split(/[;\n]/)
		.map(name => name.trim())
		.filter(Boolean)
}

/** Date, document type, then principal and witness names, as on the SC register. */
function documentInfoBlock(
	date: string,
	documentType: string,
	principals: string[],
	witnesses: string[]
): string {
	const rows = [date, documentType, ""]
	const principalNames = principals.map(name => name.trim()).filter(Boolean)
	const witnessNames = witnesses.map(name => name.trim()).filter(Boolean)
	if (principalNames.length > 0) rows.push(`Principal: ${principalNames.join(", ")}`)
	if (witnessNames.length > 0) rows.push(`Witness: ${witnessNames.join(", ")}`)
	return `<div class="req">${lines(rows)}</div>`
}

function requestedDocumentInfoCell(act: RegistryAct): string {
	const blocks = [
		documentInfoBlock(
			documentInfoDate(act.executedAt),
			electronicDocumentType(act.documentTitle),
			act.principals.map(principal => principal.name),
			act.witnesses
		),
	]
	for (const req of act.enbAccessRequests ?? []) {
		const form = req.enbComplianceForm ?? req.ctcComplianceForm
		if (!form) {
			const title = req.registryActTitle?.trim()
			if (title) blocks.push(documentInfoBlock("—", electronicDocumentType(title), [], []))
			continue
		}
		blocks.push(
			documentInfoBlock(
				form.notarialActDate.trim() || "—",
				form.documentType.trim() || "—",
				splitPartyNames(form.principalNames),
				splitPartyNames(form.witnessNames)
			)
		)
	}
	return blocks.join("")
}

function statusCell(act: RegistryAct): string {
	const actStatus = notarialBookStatusLabel(act)
	const items = [actStatus]
	for (const req of act.enbAccessRequests ?? []) {
		if (req.outcome === "granted") items.push("Request granted")
		else if (req.outcome === "refused")
			items.push(`Request denied (${req.refusalReason?.trim() || "reason on file"})`)
		else items.push("Request pending ENP decision")
	}
	return bulletList(items)
}

function registerRowCells(act: RegistryAct, profile: UserProfile, nfn: string | null): Cell[] {
	const principalNames = act.principals.map(p => p.name)
	const principalAddresses = act.principals.map(p => p.address?.trim() || null)
	const witnessAddresses = act.witnesses.map(
		name => act.witnessAddressByName?.[name.trim().toLowerCase()]?.trim() || null
	)

	return [
		auto(text(displayEntryNumber(act))),
		manual(notarialActCell(act)),
		manual(dateTimeCell(act.executedAt)),
		manual(documentDescriptionCell(act)),
		auto(partyBlocks(act, principalNames, "principal", principalAddresses)),
		auto(signatureCell(act, "principal", principalNames.length)),
		auto(partyBlocks(act, act.witnesses, "witness", witnessAddresses)),
		auto(signatureCell(act, "witness", act.witnesses.length)),
		auto(text(resolveFeeColumn(act))),
		auto(locationCell(act)),
		auto(text(scNotarizationMode(act.sessionMode))),
		manual(remarksCell(act)),
		auto(documentReferenceCell(act, profile, nfn)),
		auto(purposeCell(act)),
		auto(requestedDocumentInfoCell(act)),
		manual(statusCell(act)),
	]
}

function buildRegisterBodyRows(
	acts: RegistryAct[],
	profile: UserProfile,
	nfn: string | null
): string {
	const minRows = 3
	const rows = acts.map(act => {
		const cells = registerRowCells(act, profile, nfn)
		const voidClass = act.completionStatus === "void" ? ' class="void-entry"' : ""
		return `<tr${voidClass}>${cells.map(c => `<td class="${c.tone}">${c.html}</td>`).join("")}</tr>`
	})
	for (let i = rows.length; i < minRows; i++) {
		rows.push(
			`<tr>${Array.from({ length: NOTARIAL_REGISTER_COLUMN_COUNT }, () => "<td>&nbsp;</td>").join("")}</tr>`
		)
	}
	return rows.join("")
}

function parseBookYearKey(
	bookYearKey: string | null | undefined
): { year: number; month: number } | null {
	const raw = bookYearKey?.trim()
	if (!raw) return null
	const [yearStr, monthStr] = raw.split("-")
	const year = Number.parseInt(yearStr ?? "", 10)
	const month = Number.parseInt(monthStr ?? "", 10)
	if (!Number.isInteger(year) || year < 1000) return null
	if (!Number.isInteger(month) || month < 1 || month > 12) return null
	return { year, month }
}

function footerPageMeta(
	acts: RegistryAct[],
	bookYearKey?: string | null
): {
	pageNo: string
	bookMonthNo: string
	yearNo: string
} {
	const ref = acts[0]
	const fromKey = parseBookYearKey(bookYearKey)
	const fromAct = (() => {
		if (!ref) return null
		const iso = ref.executedAt || ref.date
		const d = new Date(iso)
		if (Number.isNaN(d.getTime())) return null
		return parseBookYearKey(manilaBookYearKey(d))
	})()
	const fromToday = parseBookYearKey(manilaBookYearKey(new Date()))
	const resolved = fromKey ?? fromAct ?? fromToday ?? { year: new Date().getFullYear(), month: 1 }
	const monthNo = String(resolved.month).padStart(2, "0")
	// SC monthly book number = calendar month (1=Jan … 12=Dec). Prefer stored bookNo, else month.
	const storedBook = ref?.bookNo?.trim()
	const bookNo =
		storedBook && /^\d{1,2}$/.test(storedBook)
			? String(Number.parseInt(storedBook, 10))
			: String(resolved.month)
	return {
		pageNo: (ref?.pageNo?.trim() || "001").replace(/\D/g, "").padStart(3, "0").slice(-3) || "001",
		bookMonthNo: `${bookNo}/${monthNo}`,
		yearNo: String(resolved.year),
	}
}

export function buildNotarialRegisterHtml(
	acts: RegistryAct[],
	ctx: NotarialRegisterExportContext
): string {
	const { profile } = ctx
	const enpName = formatEnpDisplayName(profile)
	const roll = profile.rollNumber?.trim() || "—"
	const commission = profile.commissionNumber?.trim() || "—"
	const commissionStart = formatCommissionDate(profile.rollDate)
	const commissionEnd = formatCommissionDate(profile.commissionExpiry)
	const enfAccreditation = ctx.enfAccreditationNo?.trim() || ENF_ACCREDITATION_PLACEHOLDER
	const { pageNo, bookMonthNo, yearNo } = footerPageMeta(acts, ctx.bookYearKey)
	const bodyRows = buildRegisterBodyRows(acts, profile, ctx.enfAccreditationNo?.trim() || null)
	const scSealUrl = registerAssetUrl(ctx.assetOrigin, REGISTER_ASSET_PATHS.scSeal)
	const ensSealUrl = registerAssetUrl(ctx.assetOrigin, REGISTER_ASSET_PATHS.ensSeal)
	const enfLogoUrl = registerAssetUrl(ctx.assetOrigin, REGISTER_ASSET_PATHS.enfLogo)
	const quanbyLogoUrl = registerAssetUrl(ctx.assetOrigin, REGISTER_ASSET_PATHS.quanbyLogo)
	const signatureSrc = signatureImageSrc(ctx.enpSignatureImageData)
	const printScript =
		ctx.autoPrint === false
			? ""
			: `<script>
  window.addEventListener("load", function () {
    window.setTimeout(function () { window.print(); }, 300);
  });
</script>`
	const enpSignatureBox = signatureSrc
		? `<div class="sig-box signed"><img class="enp-sig-img" src="${escapeHtml(signatureSrc)}" alt="ENP signature" /><div>ENP Digital Signature — ${escapeHtml(enpName)}</div></div>`
		: `<div class="sig-box"><strong>ENP Digital Signature</strong></div>`

	return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<title>Electronic Notarial Register</title>
<style>
  @page { size: landscape; margin: 8mm; }
  * { box-sizing: border-box; }
  body {
    font-family: "Times New Roman", Times, serif;
    font-size: 7pt;
    color: #000;
    margin: 0;
    padding: 0;
  }
  .sheet { width: 100%; }
  .header-grid {
    display: grid;
    grid-template-columns: 1fr 2.2fr 1fr;
    gap: 6px;
    align-items: start;
    margin-bottom: 8px;
  }
  .box {
    border: 1px solid #000;
    padding: 4px 6px;
    font-size: 7pt;
    line-height: 1.35;
  }
  .box.dashed { border-style: dashed; color: #666; }
  .enp-box { min-height: 58px; }
  .enp-box .indent { padding-left: 10px; font-style: italic; }
  .title-seals {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 10px;
    text-align: center;
  }
  .title-seals .seal-img {
    width: 56px;
    height: 56px;
    object-fit: contain;
    flex-shrink: 0;
    display: block;
  }
  .title-text .court {
    font-family: "Old English Text MT", "UnifrakturMaguntia", "Times New Roman", serif;
    font-size: 13pt;
    margin: 0;
  }
  .title-text .ens { font-size: 8.5pt; font-weight: 700; margin: 2px 0 0; letter-spacing: 0.03em; }
  .title-text .register { font-size: 8.5pt; font-weight: 700; margin: 2px 0 0; letter-spacing: 0.08em; }
  .enf-logo-wrap {
    display: flex;
    align-items: center;
    justify-content: center;
    min-height: 40px;
  }
  .enf-logo-wrap img { max-width: 100%; max-height: 52px; object-fit: contain; }
  .cert { font-size: 8pt; margin-bottom: 6px; }
  .cert p { margin: 0; }
  .cert .fil { font-style: italic; color: #555; font-size: 6.5pt; margin-bottom: 4px; display: flex; justify-content: space-between; gap: 16px; }
  .cert-facility { display: flex; align-items: flex-end; gap: 12px; }
  .facility-line { border-bottom: 1px solid #000; min-width: 220px; padding: 0 4px; font-weight: 700; color: #000; font-style: normal; white-space: nowrap; display: inline-block; }
  .sig-box {
    border: 1px solid #000;
    min-width: 170px;
    min-height: 32px;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 6.5pt;
    margin-left: 12px;
  }
  .sig-box.signed {
    flex-direction: column;
    justify-content: flex-end;
    min-height: 52px;
    padding: 2px 6px;
    font-size: 6pt;
  }
  .sig-box .enp-sig-img { max-height: 38px; max-width: 160px; object-fit: contain; }
  table.register {
    width: 100%;
    border-collapse: collapse;
    table-layout: fixed;
    font-size: 5.8pt;
  }
  table.register th,
  table.register td {
    border: 1px solid #000;
    padding: 3px;
    vertical-align: top;
    word-wrap: break-word;
    overflow-wrap: anywhere;
  }
  table.register th {
    font-weight: 700;
    text-align: left;
    font-size: 5.4pt;
    line-height: 1.15;
  }
  table.register th .sub { font-weight: 400; font-style: italic; }
  table.register td ul { margin: 0; padding-left: 9px; }
  table.register td em { display: block; }
  table.register td .party + .party,
  table.register td .sig + .sig,
  table.register td .req + .req { margin-top: 4px; padding-top: 4px; border-top: 1px dotted #999; }
  table.register td .evidence { margin-top: 2px; }
  table.register td .muted { color: #555; font-style: italic; }
  table.register td .nrid { margin-top: 3px; }
  table.register td .sig-img { display: block; max-width: 100%; max-height: 28px; object-fit: contain; }
  table.register tr.void-entry td { background: #fff5f5; }
  td.auto { color: #0d6b0d; }
  td.manual { color: #0a0a8a; }
  .footer {
    display: flex;
    justify-content: space-between;
    align-items: flex-end;
    margin-top: 8px;
    gap: 16px;
  }
  .quanby-logo {
    display: block;
    height: auto;
    max-height: 44px;
    width: auto;
    max-width: 280px;
    object-fit: contain;
  }
  .legend {
    border: 1px dashed #000;
    padding: 3px 8px;
    font-size: 6.5pt;
    line-height: 1.4;
  }
  .legend .g { color: #0d6b0d; font-weight: 700; }
  .legend .b { color: #0a0a8a; font-weight: 700; }
  .page-boxes {
    display: flex;
    margin-top: 10px;
    justify-content: flex-end;
  }
  .page-box {
    border: 1px solid #000;
    padding: 2px 10px;
    min-width: 72px;
    font-size: 6.5pt;
  }
  .page-box + .page-box { border-left: none; }
  .page-box strong { display: block; font-size: 6pt; }
  .watermark {
    position: fixed;
    inset: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    pointer-events: none;
    z-index: 0;
    opacity: 0.12;
    font-size: 72pt;
    font-weight: 700;
    color: #888;
    transform: rotate(-35deg);
  }
  .content { position: relative; z-index: 1; }
  @media print {
    .watermark { opacity: 0.1; }
    body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  }
</style>
</head>
<body>
<div class="watermark">DRAFT</div>
<div class="content sheet">
  <div class="header-grid">
    <div class="box enp-box">
      <div><strong>ENP Name:</strong> ${escapeHtml(enpName)}</div>
      <div><strong>Roll Number:</strong> ${escapeHtml(roll)}</div>
      <div>ENP Commission No.: ${escapeHtml(commission)}</div>
      <div>Commissioning Validity:</div>
      <div class="indent">Start: ${escapeHtml(commissionStart)} &nbsp;&nbsp; End: ${escapeHtml(commissionEnd)}</div>
    </div>
    <div class="title-seals">
      <img class="seal-img" src="${escapeHtml(scSealUrl)}" alt="Supreme Court of the Philippines" />
      <div class="title-text">
        <p class="court">Supreme Court of the Philippines</p>
        <p class="ens">Electronic Notary Services</p>
        <p class="register">NOTARIAL REGISTER</p>
      </div>
      <img class="seal-img" src="${escapeHtml(ensSealUrl)}" alt="Electronic Notary Services" />
    </div>
    <div>
      <div class="box dashed" style="margin-bottom:4px;">
        <div class="enf-logo-wrap">
          <img src="${escapeHtml(quanbyLogoUrl)}" alt="${escapeHtml(brand.operator)}" />
        </div>
      </div>
      <div class="box">ENF Accreditation No. ${escapeHtml(enfAccreditation)}</div>
    </div>
  </div>

  <div class="cert">
    <p>I certify that the instruments listed below were sworn to or acknowledged before me pursuant to the Rules on Electronic Notarization. I further certify to the accuracy and chronology of the entries</p>
    <div class="fil">
      <span>Pinapatunayan ko na ang mga kasulatang nakatala sa ibaba ay pinanumpaan o kinilala sa harap ko alinsunod sa Mga Panuntunan sa Elektronikong Notaryo.</span>
      <span>Pinatutunayan ko rin ang kawastuhan at sunod-sunod na pagkakatala</span>
    </div>
    <div class="cert-facility">
      <div>
        <p>in this Electronic Notarial Book, using the facility <span class="facility-line">${escapeHtml(FACILITY_NAME)}</span></p>
        <div class="fil"><span>Sa aklat na ito, na isinagawa gamit ang pasilidad <span class="facility-line">${escapeHtml(FACILITY_NAME)}</span></span></div>
      </div>
      ${enpSignatureBox}
    </div>
  </div>

  <table class="register">
    <colgroup>
      <col style="width:6%" /><col style="width:6.5%" /><col style="width:5%" /><col style="width:7.5%" />
      <col style="width:8.5%" /><col style="width:6.5%" /><col style="width:8%" /><col style="width:6%" />
      <col style="width:3.5%" /><col style="width:7%" /><col style="width:4%" /><col style="width:6.5%" />
      <col style="width:6.5%" /><col style="width:5%" /><col style="width:7%" /><col style="width:6.5%" />
    </colgroup>
    <thead>
      <tr>
        <th>ENTRY NO.</th>
        <th>NOTARIAL ACT <span class="sub">[or NOTARIAL REQUEST]</span></th>
        <th>DATE &amp; TIME OF NOTARIZATION</th>
        <th>DOCUMENT TITLE OR DESCRIPTION</th>
        <th>NAME &amp; ADDRESS OF THE PRINCIPAL(S) <span class="sub">[or Requesting Party(ies)]</span> AND COMPETENT EVIDENCE OF IDENTITY</th>
        <th>SIGNATURE OF PRINCIPAL(S) <span class="sub">[or Requesting Party(ies)]</span></th>
        <th>NAME &amp; ADDRESS OF WITNESS(ES) AND COMPETENT EVIDENCE OF IDENTITY</th>
        <th>SIGNATURE OF WITNESS(ES)</th>
        <th>FEES CHARGED</th>
        <th>LOCATION OF THE PARTIES AT THE TIME OF NOTARIZATION</th>
        <th>MODE OF NOTARIZATION <span class="sub">[IEN or REN]</span></th>
        <th>ENP'S REMARKS <span class="sub">[including reasons for not completing an electronic notarial act]</span></th>
        <th>DOCUMENT REFERENCE NO. <span class="sub">(ENF No.-ENP No.-Entry No. and SC Notarial Registry ID / NRID)</span></th>
        <th>PURPOSE OF REQUEST</th>
        <th>DOCUMENT INFORMATION SPECIFIED BY THE REQUESTING PARTY <span class="sub">[Month, Year, Type of Electronic Document, Name of Principals and Witnesses]</span></th>
        <th>STATUS OF NOTARIAL ACT OR NOTARIAL REQUEST</th>
      </tr>
    </thead>
    <tbody>${bodyRows}</tbody>
  </table>

  <div class="footer">
    <img class="quanby-logo" src="${escapeHtml(enfLogoUrl)}" alt="${escapeHtml(ENF_NAME)}" />
    <div class="legend">
      <div><strong>Legend of columns:</strong></div>
      <div><span class="g">Green</span> – auto-filled data</div>
      <div><span class="b">Blue</span> – for input</div>
    </div>
  </div>
  <div class="page-boxes">
    <div class="page-box"><strong>PAGE NO.</strong>${escapeHtml(pageNo)}</div>
    <div class="page-box"><strong>BOOK/MONTH NO.</strong>${escapeHtml(bookMonthNo)}</div>
    <div class="page-box"><strong>YEAR NO.</strong>${escapeHtml(yearNo)}</div>
  </div>
</div>
${printScript}
</body>
</html>`
}

/** Opens the register in a new tab and triggers print (Save as PDF). */
export function openNotarialRegisterPrintWindow(html: string): void {
	const blob = new Blob([html], { type: "text/html;charset=utf-8" })
	const url = URL.createObjectURL(blob)

	const win = window.open(url, "_blank")
	if (win) {
		win.addEventListener("load", () => URL.revokeObjectURL(url), { once: true })
		return
	}

	URL.revokeObjectURL(url)

	const iframe = document.createElement("iframe")
	iframe.setAttribute("title", "Notarial register export")
	iframe.style.cssText =
		"position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden"
	iframe.srcdoc = html
	document.body.appendChild(iframe)

	iframe.onload = () => {
		try {
			iframe.contentWindow?.focus()
			iframe.contentWindow?.print()
		} finally {
			window.setTimeout(() => iframe.remove(), 500)
		}
	}
}
