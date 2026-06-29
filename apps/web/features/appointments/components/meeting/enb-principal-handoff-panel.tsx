"use client"

import * as React from "react"
import { LinkSquare02Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { Button } from "@/core/components/ui/button"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import { isLocalhostEnbSignUrl } from "@/features/appointments/lib/enb-sign-page-url"

import { MeetingPaymentQrCanvas } from "./meeting-payment-qr"

interface EnbPrincipalHandoffPanelProps {
	signUrl: string
	principalLabel?: string
	/** Screen-reader label for the QR canvas. Defaults to notarial book copy. */
	qrLabel?: string
}

/** In-person handoff: QR + open link so signers can complete signing without opening email. */
export function EnbPrincipalHandoffPanel({
	signUrl,
	principalLabel = "the principal",
	qrLabel,
}: EnbPrincipalHandoffPanelProps) {
	const [copied, setCopied] = React.useState(false)

	function handleCopy() {
		if (!signUrl) return
		navigator.clipboard.writeText(signUrl).then(() => {
			setCopied(true)
			setTimeout(() => setCopied(false), 2000)
		})
	}

	function handleOpen() {
		if (!signUrl) return
		window.open(signUrl, "_blank", "noopener,noreferrer")
	}

	if (!signUrl) return null

	const linkIsLocalhost = isLocalhostEnbSignUrl(signUrl)

	return (
		<div className="bg-muted/40 space-y-3 rounded-lg border p-3">
			<div className="space-y-1">
				<p className="text-sm font-medium">Sign without opening email</p>
				<p className="text-muted-foreground text-xs leading-relaxed">
					For in-person notarization, have {principalLabel} scan this QR code or tap{" "}
					<strong className="text-foreground">Open signing page</strong> on their phone. We still
					send the link by email as a backup.
				</p>
				{linkIsLocalhost ? (
					<p className="text-xs leading-relaxed text-amber-600 dark:text-amber-500">
						This link uses localhost — it will not work on the principal&apos;s phone. Set{" "}
						<code className="text-[11px]">NEXT_PUBLIC_APP_URL</code> in{" "}
						<code className="text-[11px]">apps/web/.env</code> to a URL their device can reach (same
						Wi‑Fi LAN or ngrok), then restart the web app.
					</p>
				) : null}
			</div>

			<MeetingPaymentQrCanvas
				payload={signUrl}
				label={qrLabel ?? `QR code for ${principalLabel} to sign the notarial book`}
			/>

			<div className="flex flex-col gap-2 sm:flex-row">
				<Button type="button" className="flex-1" onClick={handleOpen}>
					<HugeiconsIcon icon={LinkSquare02Icon} strokeWidth={2} className="size-4" aria-hidden />
					Open signing page
				</Button>
				<Button type="button" variant="outline" className="flex-1" onClick={handleCopy}>
					{copied ? "Copied!" : "Copy link"}
				</Button>
			</div>

			<div className="space-y-1.5">
				<Label className="text-xs">Signing link</Label>
				<Input readOnly value={signUrl} className="text-xs" />
			</div>
		</div>
	)
}
