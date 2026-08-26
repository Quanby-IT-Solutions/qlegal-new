"use client"

import * as React from "react"
import { Copy01Icon, LinkSquare02Icon } from "@hugeicons/core-free-icons"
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
	/** Hide local opening when this is rendered on the notary's device for signer handoff. */
	showOpenButton?: boolean
}

/** In-person handoff: QR + open link so signers can complete signing without opening email. */
export function EnbPrincipalHandoffPanel({
	signUrl,
	principalLabel = "the principal",
	qrLabel,
	compact = false,
	showOpenButton = true,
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
			<div className="bg-muted/40 max-w-full overflow-hidden rounded-lg border p-3">
				<div className="flex flex-col gap-3 sm:flex-row">
					<MeetingPaymentQrCanvas
						payload={signUrl}
						width={qrWidth}
						className="mx-auto shrink-0 self-start p-2 sm:mx-0"
						label={qrLabel ?? `QR code for ${principalLabel} to sign`}
					/>
					<div className="min-w-0 flex-1 space-y-2">
						<p className="text-muted-foreground text-xs leading-relaxed">
							Have {principalLabel} scan the QR
							{showOpenButton ? " or open the link on their phone" : ""}. Email and Messages are
							also sent as backup.
						</p>
						<div className="flex min-w-0 flex-col gap-2">
							{showOpenButton ? (
								<Button type="button" size="sm" className="w-full" onClick={handleOpen}>
									<HugeiconsIcon
										icon={LinkSquare02Icon}
										strokeWidth={2}
										className="size-4"
										aria-hidden
									/>
									Open
								</Button>
							) : null}
							<div className="flex min-w-0">
								<Input
									readOnly
									value={signUrl}
									className="min-w-0 rounded-r-none border-r-0 text-xs"
									aria-label="Signing link"
								/>
								<Button
									type="button"
									size="icon"
									variant="outline"
									className="size-9 shrink-0 rounded-l-none"
									onClick={handleCopy}
									aria-label={copied ? "Signing link copied" : "Copy signing link"}
									title={copied ? "Copied" : "Copy signing link"}
								>
									<HugeiconsIcon icon={Copy01Icon} strokeWidth={2} className="size-4" />
								</Button>
							</div>
						</div>
					</div>
				</div>
			</div>
		)
	}

	return (
		<div className="bg-muted/40 max-w-full overflow-hidden rounded-lg border p-3">
			<div className="space-y-1">
				<p className="text-sm font-medium">Sign without opening email</p>
				<p className="text-muted-foreground text-xs leading-relaxed">
					For in-person notarization, have {principalLabel} scan this QR code or tap{" "}
					{showOpenButton ? (
						<>
							<strong className="text-foreground">Open signing page</strong> on their phone.{" "}
						</>
					) : (
						"copy the link to their phone. "
					)}
					We still send the link by email and Messages as a backup.
				</p>
			</div>

			<div className={cn("mt-3 flex min-w-0 gap-4", "flex-col sm:flex-row sm:items-start")}>
				<MeetingPaymentQrCanvas
					payload={signUrl}
					width={qrWidth}
					className="mx-auto shrink-0 sm:mx-0"
					label={qrLabel ?? `QR code for ${principalLabel} to sign the notarial book`}
				/>
				<div className="min-w-0 flex-1 space-y-2">
					{showOpenButton ? (
						<Button type="button" className="w-full" onClick={handleOpen}>
							<HugeiconsIcon
								icon={LinkSquare02Icon}
								strokeWidth={2}
								className="size-4"
								aria-hidden
							/>
							Open signing page
						</Button>
					) : null}
					<div className="flex min-w-0">
						<Input
							readOnly
							value={signUrl}
							className="min-w-0 rounded-r-none border-r-0 text-xs"
							aria-label="Signing link"
						/>
						<Button
							type="button"
							size="icon"
							variant="outline"
							className="size-10 shrink-0 rounded-l-none"
							onClick={handleCopy}
							aria-label={copied ? "Signing link copied" : "Copy signing link"}
							title={copied ? "Copied" : "Copy signing link"}
						>
							<HugeiconsIcon icon={Copy01Icon} strokeWidth={2} className="size-4" />
						</Button>
					</div>
				</div>
			</div>
		</div>
	)
}
