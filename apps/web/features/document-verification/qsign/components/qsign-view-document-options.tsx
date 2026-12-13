"use client"

import * as React from "react"
import { ArrowLeft01Icon, LockIcon, Mail01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import type { DocumentVerificationVerified } from "@repo/contracts"

import { Button } from "@/core/components/ui/button"
import { cn } from "@/core/lib/utils"

import { remainingLabel } from "../lib/document-view-setting-client"
import { formatManilaDateTime } from "../lib/format"

export type ViewDocumentOption = "code" | "password"

interface QsignViewDocumentOptionsProps {
	view: DocumentVerificationVerified["fullDocumentView"]
	/** Legacy packages only: show the document-password option. */
	hasDocumentPassword: boolean
	/** Start the Tier 2 email one-time code. */
	onRequestCode: () => void
	/** Open the document password card. */
	onUsePassword: () => void
	/**
	 * The option the user just came back from: its button gets focus on mount so keyboard
	 * and screen-reader users land where they left. `null` on first render (no focus move).
	 */
	returnFocusTo?: ViewDocumentOption | null
}

function OptionCard({
	icon,
	title,
	titleId,
	children,
	action,
	disabled,
}: {
	icon: typeof LockIcon
	title: string
	titleId: string
	children: React.ReactNode
	action: React.ReactNode
	disabled?: boolean
}) {
	return (
		<li
			className={cn(
				"bg-card flex flex-col gap-3 rounded-xl border p-4 sm:p-5",
				disabled && "bg-muted/40"
			)}
			aria-labelledby={titleId}
		>
			<div className="flex items-start gap-3">
				<span
					className={cn(
						"flex size-9 shrink-0 items-center justify-center rounded-full",
						disabled ? "bg-muted text-muted-foreground" : "bg-primary/10 text-primary"
					)}
					aria-hidden
				>
					<HugeiconsIcon icon={icon} strokeWidth={2} className="size-5" />
				</span>
				<h3 id={titleId} className="pt-1.5 text-base leading-snug font-semibold">
					{title}
				</h3>
			</div>
			<div className="text-muted-foreground flex flex-1 flex-col gap-2 text-sm leading-relaxed">
				{children}
			</div>
			<div>{action}</div>
		</li>
	)
}

/**
 * "View document" under the public record: a verifier's email one-time code (while the
 * principal's view setting allows it) and, for legacy packages only, the document password.
 */
export function QsignViewDocumentOptions({
	view,
	hasDocumentPassword,
	onRequestCode,
	onUsePassword,
	returnFocusTo = null,
}: QsignViewDocumentOptionsProps) {
	const sectionRef = React.useRef<HTMLElement>(null)
	const baseId = React.useId()
	const codeTitleId = `${baseId}-code`
	const passwordTitleId = `${baseId}-password`
	const codeReasonId = `${baseId}-code-reason`

	React.useEffect(() => {
		if (!returnFocusTo) return
		const target =
			returnFocusTo === "password" && hasDocumentPassword
				? "password"
				: returnFocusTo === "code" && view.allowed
					? "code"
					: hasDocumentPassword
						? "password"
						: "code"
		sectionRef.current?.querySelector<HTMLButtonElement>(`[data-view-option="${target}"]`)?.focus()
		// Mount only: focus returns once, when a panel closes.
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [])

	const left = view.allowed ? remainingLabel(view.expiresAt) : null
	const disabledReason =
		view.mode === "off"
			? "Viewing is turned off: the principal has not allowed others to open the full document."
			: "The viewing window has ended: the principal allowed others to view it for a limited time only."

	return (
		<section ref={sectionRef} aria-labelledby={`${baseId}-heading`} className="flex flex-col gap-3">
			<div className="flex flex-col gap-1">
				<h2 id={`${baseId}-heading`} className="text-lg font-semibold">
					View the full document
				</h2>
				<p className="text-muted-foreground text-sm">
					Choose the option that fits you. The verified record above does not depend on it.
				</p>
			</div>
			<ul
				className={cn(
					"grid gap-3",
					hasDocumentPassword ? "sm:grid-cols-2" : "sm:grid-cols-1 sm:max-w-xl"
				)}
			>
				<OptionCard
					icon={Mail01Icon}
					title="I'm verifying this document"
					titleId={codeTitleId}
					disabled={!view.allowed}
					action={
						<Button
							data-view-option="code"
							type="button"
							className="w-full sm:w-auto"
							onClick={onRequestCode}
							disabled={!view.allowed}
							aria-describedby={view.allowed ? undefined : codeReasonId}
						>
							Email me a one-time code
						</Button>
					}
				>
					<p>
						Get a one-time code by email to open the sealed PDF. The principal is told when you view
						it.
					</p>
					<p>
						<span className="text-foreground font-medium">Opens:</span> the sealed document (PDF)
						only.
					</p>
					{view.allowed ? (
						<p className="text-foreground">
							{view.expiresAt ? (
								<>
									Viewing allowed until {formatManilaDateTime(view.expiresAt)}
									{left ? <span className="text-muted-foreground"> ({left})</span> : null}.
								</>
							) : (
								"Viewing is allowed by the principal."
							)}
						</p>
					) : (
						<p id={codeReasonId} className="text-foreground">
							{disabledReason}
						</p>
					)}
				</OptionCard>
				{hasDocumentPassword ? (
					<OptionCard
						icon={LockIcon}
						title="I'm a party / have the document password"
						titleId={passwordTitleId}
						action={
							<Button
								data-view-option="password"
								type="button"
								variant={view.allowed ? "outline" : "default"}
								className="w-full sm:w-auto"
								onClick={onUsePassword}
							>
								Use document password
							</Button>
						}
					>
						<p>
							Enter the 12-character password sent with the notarized copy. It works whatever the
							viewing setting.
						</p>
						<p>
							<span className="text-foreground font-medium">Opens:</span> the sealed document, its
							signing history, signers and certificate of completion.
						</p>
						{view.viewerIsParty && !view.allowed ? (
							<p className="text-foreground">
								As a party to this document, you can still open it here.
							</p>
						) : null}
					</OptionCard>
				) : null}
			</ul>
		</section>
	)
}

/** "Back to options": closes the open panel and returns to the two choices. */
export function BackToViewOptions({
	onClick,
	disabled,
}: {
	onClick: () => void
	disabled?: boolean
}) {
	return (
		<Button
			type="button"
			variant="link"
			size="sm"
			className="text-muted-foreground hover:text-foreground h-auto self-start px-0"
			onClick={onClick}
			disabled={disabled}
		>
			<HugeiconsIcon icon={ArrowLeft01Icon} strokeWidth={2} aria-hidden />
			Back to options
		</Button>
	)
}
