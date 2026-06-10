import type { UserProfile } from "@repo/contracts"

import { displayEntryNumber, type RegistryAct } from "./fixtures"
import { formatScEntryNo } from "./sc-entry-number"
import { scNotarialActLabel, scNotarizationMode } from "./sc-notarial-act-labels"

export { formatScEntryNo } from "./sc-entry-number"

const ENF_NAME = "Quanby Legal"
const ENF_ACCREDITATION_PLACEHOLDER = "—"
const FACILITY_NAME = "Quanby Legal — Electronic Notary Services"

export type NotarialRegisterExportContext = {
	profile: UserProfile
	/** Site origin for absolute image URLs (required when HTML is opened via blob: URL). */
	assetOrigin: string
	/** Optional ENF accreditation number when configured for the deployment. */
	enfAccreditationNo?: string
}

const REGISTER_ASSET_PATHS = {
	scSeal: "/registry/sc-seal.svg",
	enfLogo: "/LOGO.png",
} as const

function registerAssetUrl(origin: string, path: string): string {
	const base = origin.replace(/\/$/, "")
	return `${base}${path}`
}

function escapeHtml(value: string): string {
	return value
		.replace(/&/g, "&amp;")
		.replace(/</g, "&lt;")
		.replace(/>/g, "&gt;")
		.replace(/"/g, "&quot;")
}

function normalizeSignatureImageSrc(data: string | null | undefined): string | null {
	const trimmed = data?.trim()
	if (!trimmed) return null
	if (trimmed.startsWith("data:image")) return trimmed
	if (trimmed.startsWith("data:")) return trimmed
	// Syncfusion SignatureComponent returns raw PNG base64 without a data-URL prefix.
	return `data:image/png;base64,${trimmed}`
}

function formatEnpDisplayName(profile: UserProfile): string {
	const prefix = profile.namePrefix?.trim()
	const name = profile.name.trim()
	return prefix ? `${prefix} ${name}` : name
}

function formatCommissionDate(iso: string | null | undefined): string {
	if (!iso?.trim()) return "—"
	const d = new Date(iso)
	if (Number.isNaN(d.getTime())) return iso
	return d.toLocaleDateString("en-PH", { day: "2-digit", month: "long", year: "numeric" })
}

function formatScDateTime(iso: string): string {
	const d = new Date(iso)
	if (Number.isNaN(d.getTime())) return iso
	return d.toLocaleString("en-PH", {
		day: "2-digit",
		month: "long",
		year: "numeric",
		hour: "2-digit",
		minute: "2-digit",
		hour12: false,
	})
}

function formatPartyBlock(
	names: { name: string; role: string }[],
	fallbackAddress: string | null
): string {
	if (names.length === 0) return "—"
	return names
		.map(p => {
			const role = p.role.trim()
			const idEvidence = role && !/\bwitness\b/i.test(role) ? role : "Competent evidence on file"
			const address = fallbackAddress?.trim() || "Address on file"
			return `${p.name.trim()}, ${address}, ${idEvidence}`
		})
		.join("; ")
}

function formatWitnessBlock(witnesses: string[], fallbackAddress: string | null): string {
	if (witnesses.length === 0) return "—"
	const address = fallbackAddress?.trim() || "Address on file"
	return witnesses.map(w => `${w.trim()}, ${address}, Competent evidence on file`).join("; ")
}

function resolveStatus(act: RegistryAct): string {
	if (act.completionStatus === "incomplete") {
		const reason = act.incompleteReason?.trim()
		const circumstances = act.incompleteCircumstances?.trim()
		if (reason && circumstances) return `Not completed (${reason}; ${circumstances})`
		if (reason) return `Not completed (${reason})`
		return "Not completed (incomplete act recorded)"
	}
	if (act.scSync === "synced") {
		return act.documentUrl?.trim() ? "Notarized" : "Notarized"
	}
	if (act.scSync === "failed") {
		const reason = act.scFailureReason?.trim()
		return reason ? `Not completed (${reason})` : "Not completed"
	}
	if (act.pdfUploadPending) return "Not completed (document pending)"
	return "Not completed"
}

function resolveLocation(act: RegistryAct, profile: UserProfile): string {
	const geolocation = act.location?.trim()
	if (geolocation && geolocation !== "—" && !geolocation.startsWith("Book ")) {
		return geolocation
	}
	const bookPage = act.bookNo?.trim() || act.pageNo?.trim()
	if (bookPage) {
		const parts = [
			act.bookNo?.trim() ? `Book ${act.bookNo.trim()}` : null,
			act.pageNo?.trim() ? `Page ${act.pageNo.trim()}` : null,
		].filter(Boolean)
		if (parts.length) return `Within the Philippines (${parts.join(", ")})`
	}
	const area = profile.commissionArea?.trim() || profile.regionProvinceCity?.trim()
	if (area) return `Within the Philippines (${area})`
	return "Within the Philippines (geolocation on file)"
}

/** SC col. 14 — mainly for notarial requests; for acts we use appointment purpose/notes when present. */
function resolvePurposeOfRequest(act: RegistryAct): string {
	const purpose = act.appointmentPurpose?.trim()
	if (purpose) return purpose
	return "—"
}

/** SC col. 15 — month/year, document type, principals & witnesses (auto-filled summary for acts). */
function resolveDocumentInformationSpecified(act: RegistryAct): string {
	const d = new Date(act.executedAt || act.date)
	if (Number.isNaN(d.getTime())) return "—"

	const month = d.toLocaleString("en-PH", { month: "long" })
	const year = String(d.getFullYear())
	const typeLabel = scNotarialActLabel(act.actType)
	const principalNames =
		act.principals
			.map(p => p.name.trim())
			.filter(Boolean)
			.join(", ") || "None"
	const witnessNames =
		act.witnesses
			.map(w => w.trim())
			.filter(Boolean)
			.join(", ") || "None"

	return `${month}, ${year}; ${typeLabel}; Principals: ${principalNames}; Witnesses: ${witnessNames}`
}

function resolveDocumentReferenceNo(act: RegistryAct): string {
	if (act.nrid !== "—" && !act.nrid.startsWith("NRID-STUB-")) return act.nrid
	if (act.nrn !== "—") return act.nrn
	const code = act.documentCode?.trim()
	if (code) return code
	const project = act.projectUuid?.trim()
	if (project) return project
	return "—"
}

function resolveRemarks(act: RegistryAct): string {
	const enpAck = (act.ienNotarialAttestations ?? []).find(a => a.role === "enp")
	if (enpAck) {
		const when = enpAck.confirmedAt ? formatEnbSignatureWhen(enpAck.confirmedAt) : ""
		return `ENP acknowledged (${enpAck.signerName}${when ? `, ${when}` : ""}): ${enpAck.acknowledgmentText}`
	}
	if (act.scFailureReason?.trim()) return act.scFailureReason.trim()
	if (act.scSync === "pending" || act.scSync === "not_started") {
		return "Pending Supreme Court registry sync"
	}
	return "—"
}

function formatEnbSignatureWhen(signedAt: string): string {
	return new Date(signedAt).toLocaleString("en-PH", {
		day: "2-digit",
		month: "short",
		year: "numeric",
		hour: "2-digit",
		minute: "2-digit",
	})
}

function formatIenAcknowledgmentBlock(
	att: RegistryAct["ienNotarialAttestations"][number]
): string {
	const when = att.confirmedAt ? formatEnbSignatureWhen(att.confirmedAt) : ""
	return `<span class="auto" style="font-size:5.5pt;"><strong>${escapeHtml(att.signerName)}</strong> — acknowledged${when ? ` (${when})` : ""}: ${escapeHtml(att.acknowledgmentText)}</span>`
}

function formatEnbSignatureBlock(s: RegistryAct["principalEnbSignatures"][number]): string {
	const when = s.signedAt ? formatEnbSignatureWhen(s.signedAt) : ""
	const ack = s.signatureAcknowledgment?.trim()
	const caption = ack
		? `${escapeHtml(s.signerName)} — ${escapeHtml(ack)}`
		: escapeHtml(s.signerName)
	const imageSrc = normalizeSignatureImageSrc(s.signatureImageData)
	const image = imageSrc
		? `<img src="${escapeHtml(imageSrc)}" alt="Signature of ${escapeHtml(s.signerName)}" style="max-height:48px;max-width:180px;display:block;margin-bottom:2px;" />`
		: ""
	return `${image}<span class="auto" style="font-size:5.5pt;">${caption}${when ? ` (${when})` : ""}</span>`
}

function formatPrincipalEnbSignatures(act: RegistryAct): string {
	const ien = (act.ienNotarialAttestations ?? []).filter(a => a.role === "principal")
	const sigs = (act.principalEnbSignatures ?? []).filter(
		s => !s.signerRole || s.signerRole === "principal"
	)
	const parts = [
		...ien.map(formatIenAcknowledgmentBlock),
		...sigs.map(formatEnbSignatureBlock),
	]
	if (!parts.length) return "[digital signature]"
	return parts.join("<br>")
}

function formatWitnessEnbSignatures(act: RegistryAct): string {
	const ien = (act.ienNotarialAttestations ?? []).filter(a => a.role === "witness")
	const sigs = (act.principalEnbSignatures ?? []).filter(s => s.signerRole === "witness")
	const parts = [
		...ien.map(formatIenAcknowledgmentBlock),
		...sigs.map(formatEnbSignatureBlock),
	]
	if (!parts.length) return "[digital signature]"
	return parts.join("<br>")
}

function registerRowCells(act: RegistryAct, profile: UserProfile): string[] {
	const addressFallback =
		profile.officeAddress?.trim() ||
		profile.residentialAddress?.trim() ||
		profile.regionProvinceCity?.trim() ||
		null
	const auto = (text: string) => `<span class="auto">${escapeHtml(text)}</span>`
	const autoHtml = (html: string) => `<span class="auto">${html}</span>`
	const manual = (text: string) => `<span class="manual">${escapeHtml(text)}</span>`

	const status = resolveStatus(act)
	const statusHtml = act.documentUrl?.trim()
		? `${manual(status)}<br><span class="auto" style="font-size:5.5pt;">Hyperlink to document file / AVRs on file</span>`
		: manual(status)

	return [
		auto(displayEntryNumber(act)),
		manual(scNotarialActLabel(act.actType)),
		manual(formatScDateTime(act.executedAt)),
		manual(act.documentTitle.trim() || "—"),
		auto(formatPartyBlock(act.principals, addressFallback)),
		autoHtml(formatPrincipalEnbSignatures(act)),
		auto(formatWitnessBlock(act.witnesses, addressFallback)),
		autoHtml(formatWitnessEnbSignatures(act)),
		auto(act.fee > 0 ? `PHP ${act.fee.toLocaleString("en-PH")}` : "PHP"),
		manual(resolveLocation(act, profile)),
		auto(scNotarizationMode(act.sessionMode)),
		auto(resolveRemarks(act)),
		auto(resolveDocumentReferenceNo(act)),
		act.appointmentPurpose?.trim()
			? manual(resolvePurposeOfRequest(act))
			: auto(resolvePurposeOfRequest(act)),
		auto(resolveDocumentInformationSpecified(act)),
		statusHtml,
	]
}

function buildRegisterBodyRows(acts: RegistryAct[], profile: UserProfile): string {
	const minRows = 3
	const rows = acts.map(act => {
		const cells = registerRowCells(act, profile)
		return `<tr>${cells.map(c => `<td>${c}</td>`).join("")}</tr>`
	})
	for (let i = rows.length; i < minRows; i++) {
		rows.push(`<tr>${Array.from({ length: 16 }, () => "<td>&nbsp;</td>").join("")}</tr>`)
	}
	return rows.join("")
}

function footerPageMeta(acts: RegistryAct[]): { pageNo: string; monthNo: string; yearNo: string } {
	const ref = acts[0]
	if (!ref) {
		const now = new Date()
		return {
			pageNo: "001",
			monthNo: String(now.getMonth() + 1).padStart(2, "0"),
			yearNo: String(now.getFullYear()),
		}
	}
	const d = new Date(ref.executedAt || ref.date)
	return {
		pageNo: (ref.pageNo?.trim() || "001").replace(/\D/g, "").padStart(3, "0").slice(-3) || "001",
		monthNo: String(d.getMonth() + 1).padStart(2, "0"),
		yearNo: String(d.getFullYear()),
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
	const commissionEnd = formatCommissionDate(profile.commissionExpiry)
	const enfAccreditation = ctx.enfAccreditationNo?.trim() || ENF_ACCREDITATION_PLACEHOLDER
	const { pageNo, monthNo, yearNo } = footerPageMeta(acts)
	const bodyRows = buildRegisterBodyRows(acts, profile)
	const scSealUrl = registerAssetUrl(ctx.assetOrigin, REGISTER_ASSET_PATHS.scSeal)
	const enfLogoUrl = registerAssetUrl(ctx.assetOrigin, REGISTER_ASSET_PATHS.enfLogo)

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
    margin-bottom: 6px;
  }
  .box {
    border: 1px solid #000;
    padding: 4px 6px;
    min-height: 52px;
    font-size: 7pt;
    line-height: 1.35;
  }
  .box.dashed { border-style: dashed; }
  .title-block {
    text-align: center;
    padding: 2px 4px;
  }
  .title-seals {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
  }
  .title-seals .seal-img {
    width: 44px;
    height: 44px;
    object-fit: contain;
    flex-shrink: 0;
  }
  .title-seals .title-text { flex: 1; min-width: 0; }
  .enf-logo-wrap {
    display: flex;
    align-items: center;
    justify-content: center;
    min-height: 44px;
    padding: 4px;
  }
  .enf-logo-wrap img {
    max-width: 100%;
    max-height: 40px;
    object-fit: contain;
  }
  .title-block h1 {
    font-size: 11pt;
    margin: 2px 0 0;
    letter-spacing: 0.02em;
  }
  .title-block h2 {
    font-size: 13pt;
    margin: 4px 0 2px;
    font-weight: 700;
  }
  .title-block p { margin: 0; font-size: 7.5pt; }
  .cert {
    border: 1px solid #000;
    padding: 5px 8px;
    margin-bottom: 6px;
    font-size: 7pt;
    display: grid;
    grid-template-columns: 1fr auto;
    gap: 8px;
    align-items: end;
  }
  .cert p { margin: 0 0 4px; }
  .sig-box {
    border: 1px solid #000;
    min-width: 120px;
    min-height: 36px;
    text-align: center;
    font-size: 6.5pt;
    padding: 4px;
  }
  table.register {
    width: 100%;
    border-collapse: collapse;
    table-layout: fixed;
    font-size: 5.8pt;
  }
  table.register th,
  table.register td {
    border: 1px solid #000;
    padding: 2px 3px;
    vertical-align: top;
    word-wrap: break-word;
    overflow-wrap: anywhere;
  }
  table.register th {
    font-weight: 700;
    text-align: center;
    font-size: 5.5pt;
    line-height: 1.15;
    background: #f5f5f5;
  }
  .auto { color: #0d6b0d; }
  .manual { color: #0a0a8a; }
  .footer {
    display: flex;
    justify-content: flex-end;
    align-items: flex-end;
    gap: 16px;
    margin-top: 6px;
    font-size: 6.5pt;
  }
  .legend { text-align: right; line-height: 1.4; }
  .legend .auto { font-weight: 600; }
  .legend .manual { font-weight: 600; }
  .page-boxes {
    display: flex;
    gap: 6px;
  }
  .page-box {
    border: 1px solid #000;
    padding: 2px 8px;
    text-align: center;
    min-width: 48px;
  }
  .page-box strong { display: block; font-size: 5.5pt; }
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
    <div class="box">
      <div><strong>ENP Name:</strong> ${escapeHtml(enpName)}</div>
      <div><strong>Roll Number:</strong> ${escapeHtml(roll)}</div>
      <div><strong>ENP NPN:</strong> ${escapeHtml(commission)}</div>
      <div><strong>Commissioning Validity:</strong> Start: — &nbsp; End: ${escapeHtml(commissionEnd)}</div>
    </div>
    <div class="title-block">
      <div class="title-seals">
        <img class="seal-img" src="${escapeHtml(scSealUrl)}" alt="Supreme Court of the Philippines" />
        <div class="title-text">
          <p>Supreme Court of the Philippines</p>
          <p>Electronic Notary Services</p>
          <h2>NOTARIAL REGISTER</h2>
        </div>
        <img class="seal-img" src="${escapeHtml(scSealUrl)}" alt="Electronic Notary Services" />
      </div>
    </div>
    <div>
      <div class="box dashed" style="margin-bottom:4px;">
        <div class="enf-logo-wrap">
          <img src="${escapeHtml(enfLogoUrl)}" alt="${escapeHtml(ENF_NAME)}" />
        </div>
      </div>
      <div class="box" style="text-align:center;"><strong>ENF Accreditation No.</strong><br />${escapeHtml(enfAccreditation)}</div>
    </div>
  </div>

  <div class="cert">
    <div>
      <p>I certify that the instruments listed below were sworn to or acknowledged before me pursuant to the Rules on Electronic Notarization. I further certify to the accuracy and chronology of the entries in this Electronic Notarial Book, using the facility <strong>${escapeHtml(FACILITY_NAME)}</strong>.</p>
    </div>
    <div class="sig-box"><strong>ENP Digital Signature</strong></div>
  </div>

  <table class="register">
    <thead>
      <tr>
        <th>ENTRY NO.<br /><span style="font-weight:400;font-size:5pt;">Document No.-Page No.-Month No.-Year</span></th>
        <th>NOTARIAL ACT<br />[or NOTARIAL REQUEST]</th>
        <th>DATE &amp; TIME OF NOTARIZATION</th>
        <th>DOCUMENT TITLE OR DESCRIPTION</th>
        <th>NAME &amp; ADDRESS OF THE PRINCIPAL(S) [or Requesting Party(ies)] AND COMPETENT EVIDENCE OF IDENTITY</th>
        <th>SIGNATURE OF PRINCIPAL(S) [or Requesting Party(ies)]</th>
        <th>NAME &amp; ADDRESS OF WITNESS(ES) AND COMPETENT EVIDENCE OF IDENTITY</th>
        <th>SIGNATURE OF WITNESS(ES)</th>
        <th>FEES CHARGED</th>
        <th>LOCATION OF THE PARTIES AT THE TIME OF NOTARIZATION</th>
        <th>MODE OF NOTARIZATION [IEN or REN]</th>
        <th>ENP&apos;S REMARKS</th>
        <th>DOCUMENT REFERENCE NO.</th>
        <th>PURPOSE OF REQUEST</th>
        <th>DOCUMENT INFORMATION SPECIFIED BY THE REQUESTING PARTY</th>
        <th>STATUS OF NOTARIAL ACT OR NOTARIAL REQUEST</th>
      </tr>
    </thead>
    <tbody>${bodyRows}</tbody>
  </table>

  <div class="footer">
    <div class="legend">
      <div><span class="auto">Green</span> — auto-filled data</div>
      <div><span class="manual">Blue</span> — for input</div>
    </div>
    <div class="page-boxes">
      <div class="page-box"><strong>PAGE NO.</strong>${escapeHtml(pageNo)}</div>
      <div class="page-box"><strong>MONTH NO.</strong>${escapeHtml(monthNo)}</div>
      <div class="page-box"><strong>YEAR NO.</strong>${escapeHtml(yearNo)}</div>
    </div>
  </div>
</div>
<script>
  window.addEventListener("load", function () {
    window.setTimeout(function () { window.print(); }, 300);
  });
</script>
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
