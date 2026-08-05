"use client"

import { PrinterIcon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import type { EnpCommission } from "@repo/contracts"

import { Button } from "@/core/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/core/components/ui/card"

const CERTIFICATE_PRINT_ID = "enp-commission-certificate-print"

function formatDate(value: string): string {
	const date = new Date(value)
	if (Number.isNaN(date.getTime())) return value
	return new Intl.DateTimeFormat("en-PH", {
		year: "numeric",
		month: "long",
		day: "numeric",
		timeZone: "Asia/Manila",
	}).format(date)
}

function printCertificateElement(): void {
	const source = document.getElementById(CERTIFICATE_PRINT_ID)
	if (!source) return

	const iframe = document.createElement("iframe")
	iframe.setAttribute("aria-hidden", "true")
	iframe.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0;"
	document.body.appendChild(iframe)

	const doc = iframe.contentDocument
	const win = iframe.contentWindow
	if (!doc || !win) {
		iframe.remove()
		return
	}

	doc.open()
	doc.write(`<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<title>Certificate of Commission</title>
<style>
  @page { margin: 24mm; }
  body { margin: 0; background: #fff; color: #111; font-family: Georgia, "Times New Roman", serif; }
  .certificate { max-width: 720px; margin: 0 auto; text-align: center; }
  .header { font-size: 12px; font-weight: 700; letter-spacing: 0.18em; text-transform: uppercase; }
  .subheader { margin-top: 4px; font-size: 14px; font-weight: 700; letter-spacing: 0.14em; text-transform: uppercase; }
  .office { margin-top: 4px; font-size: 12px; font-weight: 600; letter-spacing: 0.12em; text-transform: uppercase; }
  .rule { margin: 32px 0; border: 0; border-top: 1px solid #ccc; height: 0; }
  .title { font-size: 12px; font-weight: 700; letter-spacing: 0.18em; text-transform: uppercase; color: #555; }
  .body { margin-top: 24px; text-align: left; font-size: 16px; line-height: 2; }
  .body .font-semibold { font-weight: 700; }
  .footer { margin-top: 48px; text-align: right; }
  .footer-title { margin: 0; font-size: 14px; font-weight: 700; }
  .footer-meta { margin: 4px 0 0; font-size: 12px; color: #555; }
</style>
</head>
<body>
  <div class="certificate">${source.innerHTML}</div>
</body>
</html>`)
	doc.close()

	const cleanup = () => iframe.remove()
	win.addEventListener("afterprint", cleanup, { once: true })
	win.focus()
	win.print()
	window.setTimeout(cleanup, 60_000)
}

export function CommissionHearingCommissionCertificate({
	commission,
}: {
	commission: EnpCommission
}) {
	return (
		<Card>
			<CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
				<div>
					<CardTitle className="text-base">Electronic notarial commission</CardTitle>
					<p className="text-muted-foreground text-sm">{commission.amNumber}</p>
				</div>
				<Button type="button" variant="outline" size="sm" onClick={printCertificateElement}>
					<HugeiconsIcon icon={PrinterIcon} className="size-4" />
					Print
				</Button>
			</CardHeader>
			<CardContent>
				<div
					id={CERTIFICATE_PRINT_ID}
					className="bg-background mx-auto max-w-3xl rounded-md border px-6 py-8 text-center"
				>
					<p className="header text-xs font-semibold tracking-[0.18em] uppercase">
						Republic of the Philippines
					</p>
					<p className="subheader mt-1 text-sm font-semibold tracking-[0.14em] uppercase">
						Supreme Court
					</p>
					<p className="office mt-1 text-xs font-medium tracking-[0.12em] uppercase">
						Electronic Notary Administrator
					</p>

					<div className="rule bg-border my-8 h-px" />

					<p className="title text-muted-foreground text-xs font-semibold tracking-[0.18em] uppercase">
						Certificate of Commission
					</p>
					<p className="body mt-6 text-left text-base leading-8">
						This is to certify that{" "}
						<span className="font-semibold">{commission.commissionedName}</span> of{" "}
						<span className="font-semibold">{commission.placeOfWork}</span> is on{" "}
						<span className="font-semibold">{formatDate(commission.commissionDate)}</span>{" "}
						commissioned by the undersigned as an Electronic Notary Public authorized to execute
						electronic notarial acts in accordance with {commission.amNumber} or the &quot;Rules on
						Electronic Notarization&quot; for a term ending on{" "}
						<span className="font-semibold">{formatDate(commission.termEndDate)}</span>.
					</p>

					<div className="footer mt-12 text-right">
						<p className="footer-title text-sm font-semibold">Electronic Notary Administrator</p>
						<p className="footer-meta text-muted-foreground text-xs">
							Issued {formatDate(commission.createdAt)}
						</p>
					</div>
				</div>
			</CardContent>
		</Card>
	)
}
