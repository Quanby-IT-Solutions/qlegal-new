"use client"

import * as React from "react"
import { LinkSquare02Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { Button } from "@/core/components/ui/button"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"

import { MeetingPaymentQrCanvas } from "./meeting-payment-qr"

interface EnbPrincipalHandoffPanelProps {
	signUrl: string
	principalLabel?: string
}

/** In-person handoff: QR + open link so principals can sign ENB without opening email. */
export function EnbPrincipalHandoffPanel({
	signUrl,
	principalLabel = "the principal",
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

	return (
		<div className="bg-muted/40 space-y-3 rounded-lg border p-3">
			<div className="space-y-1">
				<p className="text-sm font-medium">Sign without opening email</p>
				<p className="text-muted-foreground text-xs leading-relaxed">
					For in-person notarization, have {principalLabel} scan this QR code or tap{" "}
					<strong className="text-foreground">Open signing page</strong> on their phone. We still
					send the link by email as a backup.
				</p>
			</div>

			<MeetingPaymentQrCanvas
				payload={signUrl}
				label={`QR code for ${principalLabel} to sign the notarial book`}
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
