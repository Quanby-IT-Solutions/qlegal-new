"use client"

import * as React from "react"
import { LinkSquare02Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { Button } from "@/core/components/ui/button"
import { Input } from "@/core/components/ui/input"
import { cn } from "@/core/lib/utils"

import { MeetingPaymentQrCanvas } from "./meeting-payment-qr"

interface EnbPrincipalHandoffPanelProps {
	signUrl: string
	principalLabel?: string
	/** Screen-reader label for the QR canvas. Defaults to notarial book copy. */
	qrLabel?: string
	/** Tighter horizontal layout for wizard and review-queue screens. */
	compact?: boolean
}

/** In-person handoff: QR + open link so signers can complete signing without opening email. */
export function EnbPrincipalHandoffPanel({
	signUrl,
	principalLabel = "the principal",
	qrLabel,
	compact = false,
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

	const qrWidth = compact ? 152 : 200

	if (compact) {
		return (
			<div className="bg-muted/40 rounded-lg border p-3">
				<div className="flex gap-3">
					<MeetingPaymentQrCanvas
						payload={signUrl}
						width={qrWidth}
						className="mx-0 shrink-0 self-start p-2"
						label={qrLabel ?? `QR code for ${principalLabel} to sign`}
					/>
					<div className="min-w-0 flex-1 space-y-2">
						<p className="text-muted-foreground text-xs leading-relaxed">
							Have {principalLabel} scan the QR or open the link on their phone. Email and Messages
							are also sent as backup.
						</p>
						<div className="flex gap-2">
							<Button type="button" size="sm" className="flex-1" onClick={handleOpen}>
								<HugeiconsIcon
									icon={LinkSquare02Icon}
									strokeWidth={2}
									className="size-4"
									aria-hidden
								/>
								Open
							</Button>
							<Button
								type="button"
								size="sm"
								variant="outline"
								className="flex-1"
								onClick={handleCopy}
							>
								{copied ? "Copied!" : "Copy"}
							</Button>
						</div>
						<Input readOnly value={signUrl} className="text-xs" aria-label="Signing link" />
					</div>
				</div>
			</div>
		)
	}

	return (
		<div className="bg-muted/40 space-y-3 rounded-lg border p-3">
			<div className="space-y-1">
				<p className="text-sm font-medium">Sign without opening email</p>
				<p className="text-muted-foreground text-xs leading-relaxed">
					For in-person notarization, have {principalLabel} scan this QR code or tap{" "}
					<strong className="text-foreground">Open signing page</strong> on their phone. We still
					send the link by email and Messages as a backup.
				</p>
			</div>

			<div className={cn("flex gap-4", "flex-col sm:flex-row sm:items-start")}>
				<MeetingPaymentQrCanvas
					payload={signUrl}
					width={qrWidth}
					className="mx-auto shrink-0 sm:mx-0"
					label={qrLabel ?? `QR code for ${principalLabel} to sign the notarial book`}
				/>
				<div className="min-w-0 flex-1 space-y-2">
					<div className="flex flex-col gap-2 sm:flex-row">
						<Button type="button" className="flex-1" onClick={handleOpen}>
							<HugeiconsIcon
								icon={LinkSquare02Icon}
								strokeWidth={2}
								className="size-4"
								aria-hidden
							/>
							Open signing page
						</Button>
						<Button type="button" variant="outline" className="flex-1" onClick={handleCopy}>
							{copied ? "Copied!" : "Copy link"}
						</Button>
					</div>
					<Input readOnly value={signUrl} className="text-xs" aria-label="Signing link" />
				</div>
			</div>
		</div>
	)
}
