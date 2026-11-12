"use client"

import * as React from "react"
import { Copy01Icon, LinkSquare02Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { Button } from "@/core/components/ui/button"
import { Input } from "@/core/components/ui/input"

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

function SigningLinkRow({
	signUrl,
	copied,
	onCopy,
}: {
	signUrl: string
	copied: boolean
	onCopy: () => void
}) {
	return (
		<div className="flex w-full min-w-0 items-center">
			<Input
				readOnly
				value={signUrl}
				title={signUrl}
				className="w-0 min-w-0 flex-1 truncate rounded-r-none border-r-0 text-xs"
				aria-label="Signing link"
			/>
			<Button
				type="button"
				size="icon"
				variant="outline"
				className="size-8 shrink-0 rounded-l-none"
				onClick={onCopy}
				aria-label={copied ? "Signing link copied" : "Copy signing link"}
				title={copied ? "Copied" : "Copy signing link"}
			>
				<HugeiconsIcon icon={Copy01Icon} strokeWidth={2} className="size-4" aria-hidden />
			</Button>
		</div>
	)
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
		void navigator.clipboard
			.writeText(signUrl)
			.then(() => {
				setCopied(true)
				setTimeout(() => setCopied(false), 2000)
			})
			.catch(() => {})
	}

	function handleOpen() {
		if (!signUrl) return
		window.open(signUrl, "_blank", "noopener,noreferrer")
	}

	if (!signUrl) return null

	const qrWidth = compact ? 152 : 200

	if (compact) {
		return (
			<div className="bg-muted/40 @container max-w-full overflow-x-hidden rounded-lg border p-3">
				{/* Row only when this panel is wide enough for the 152px QR plus actions. */}
				<div className="flex max-w-full min-w-0 flex-col gap-3 @min-[22rem]:flex-row @min-[22rem]:items-start">
					<MeetingPaymentQrCanvas
						payload={signUrl}
						width={qrWidth}
						className="mx-auto shrink-0 self-start p-2 @min-[22rem]:mx-0"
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
								<Button
									type="button"
									size="sm"
									className="w-full min-w-0 gap-2"
									onClick={handleOpen}
								>
									<HugeiconsIcon
										icon={LinkSquare02Icon}
										strokeWidth={2}
										className="size-4 shrink-0"
										aria-hidden
									/>
									<span>Open</span>
								</Button>
							) : null}
							<SigningLinkRow signUrl={signUrl} copied={copied} onCopy={handleCopy} />
						</div>
					</div>
				</div>
			</div>
		)
	}

	return (
		<div className="bg-muted/40 @container max-w-full overflow-x-hidden rounded-lg border p-3">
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

			{/* Viewport sm:flex-row used to fire inside a sm:max-w-sm dialog, squeezing the
			    200px QR against the open button and signing link. Switch at the panel width. */}
			<div
				data-slot="enb-handoff-layout"
				className="mt-3 flex max-w-full min-w-0 flex-col items-stretch gap-3 @min-[28rem]:flex-row @min-[28rem]:items-start"
			>
				<MeetingPaymentQrCanvas
					payload={signUrl}
					width={qrWidth}
					className="mx-auto shrink-0 @min-[28rem]:mx-0"
					label={qrLabel ?? `QR code for ${principalLabel} to sign the notarial book`}
				/>
				<div className="flex w-full min-w-0 flex-1 flex-col justify-center gap-2">
					{showOpenButton ? (
						<Button
							type="button"
							className="w-full min-w-0 justify-center gap-2"
							onClick={handleOpen}
						>
							<HugeiconsIcon
								icon={LinkSquare02Icon}
								strokeWidth={2}
								className="size-4 shrink-0"
								aria-hidden
							/>
							<span>Open signing page</span>
						</Button>
					) : null}
					<SigningLinkRow signUrl={signUrl} copied={copied} onCopy={handleCopy} />
				</div>
			</div>
		</div>
	)
}
