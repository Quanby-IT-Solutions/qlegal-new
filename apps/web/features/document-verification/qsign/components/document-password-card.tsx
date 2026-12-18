"use client"

import * as React from "react"
import { Alert02Icon, LockIcon, ViewIcon, ViewOffIcon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import { Spinner } from "@/core/components/ui/spinner"
import { cn } from "@/core/lib/utils"

import {
	DocumentAccessError,
	unlockDocumentAccess,
	type DocumentAccessChannel,
} from "../lib/document-access-client"
import type { VerificationScanChannel } from "../lib/document-verification-client"
import {
	EMPTY_IDENTITY,
	identityErrors,
	IdentityErrorSummary,
	identityInput,
	QsignIdentityFields,
	useSignedInIdentityPrefill,
	type IdentityDraft,
	type IdentityFieldKey,
} from "./qsign-identity-fields"

interface DocumentPasswordCardProps {
	code: string
	channel: DocumentAccessChannel
	/**
	 * `password` is the value just accepted. It stays in memory only (never stored) so the
	 * Document tab can open a password-protected sealed PDF with pdf.js.
	 */
	onUnlocked: (token: string, password: string) => void
	/** Back to the view-document options (public verify page only). */
	onBack?: () => void
	/** Tier 1 session from the verify page, so the password step joins the same trail session. */
	verificationSessionId?: string
	/** How the code was scanned on the verify page (trail channel). */
	scanChannel?: VerificationScanChannel
}

function trailChannelOf(
	scanChannel: VerificationScanChannel | undefined,
	channel: DocumentAccessChannel
): "qr_link" | "manual_entry" | "enb" {
	if (scanChannel === "manual_entry" || scanChannel === "upload") return "manual_entry"
	if (scanChannel === "enb" || channel === "enb") return "enb"
	return "qr_link"
}

/**
 * Screen 5 State D: Legacy "Password required" gate in front of a sealed qsign document.
 * Uses the SC "Verify Your Identity" fields + document password with full multi-field validation.
 */
export function DocumentPasswordCard({
	code,
	channel,
	onUnlocked,
	onBack,
	verificationSessionId,
	scanChannel,
}: DocumentPasswordCardProps) {
	const baseId = React.useId()
	const inputId = `${baseId}-password`
	const errorId = `${baseId}-password-err`
	const fieldIds: Partial<Record<IdentityFieldKey, string>> = React.useMemo(
		() => ({
			verifierType: `${baseId}-type`,
			organizationName: `${baseId}-org`,
			givenName: `${baseId}-given`,
			middleName: `${baseId}-middle`,
			surname: `${baseId}-surname`,
			email: `${baseId}-email`,
			attest: `${baseId}-attest`,
		}),
		[baseId]
	)

	const [identity, setIdentity] = React.useState<IdentityDraft>(EMPTY_IDENTITY)
	const prefilled = useSignedInIdentityPrefill(setIdentity)
	const [password, setPassword] = React.useState("")
	const [visible, setVisible] = React.useState(false)
	const [submitting, setSubmitting] = React.useState(false)
	const [submitted, setSubmitted] = React.useState(false)
	const [touched, setTouched] = React.useState<Partial<Record<IdentityFieldKey, boolean>>>({})
	const [passwordTouched, setPasswordTouched] = React.useState(false)
	const [serverError, setServerError] = React.useState<string | null>(null)
	const errorSummaryRef = React.useRef<HTMLDivElement>(null)

	const currentErrors = React.useMemo(() => identityErrors(identity), [identity])
	const passwordError = !password.trim() ? "Enter the document password." : undefined
	const showPasswordError = (submitted || passwordTouched) && passwordError

	const markTouched = React.useCallback((field: IdentityFieldKey) => {
		setTouched(prev => (prev[field] ? prev : { ...prev, [field]: true }))
	}, [])

	async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
		event.preventDefault()
		setSubmitted(true)
		setServerError(null)
		if (Object.keys(currentErrors).length > 0 || passwordError) {
			requestAnimationFrame(() => errorSummaryRef.current?.focus())
			return
		}
		const value = password.trim()
		setSubmitting(true)
		try {
			const result = await unlockDocumentAccess(code, value, channel, {
				identity: identityInput(identity),
				verificationSessionId,
				verificationChannel: trailChannelOf(scanChannel, channel),
			})
			onUnlocked(result.token, value)
		} catch (e) {
			setServerError(
				e instanceof DocumentAccessError
					? e.message
					: "We could not check the password. Check your connection and try again."
			)
		} finally {
			setSubmitting(false)
		}
	}

	return (
		<div className="flex flex-col gap-5">
			<div className="rounded-xl bg-[#F3F6FB] px-5 py-4">
				<h2
					data-panel-heading
					tabIndex={-1}
					className="sc-focus-ring flex items-center gap-2.5 text-[22px] font-bold text-[#0B2A68] outline-none"
				>
					<HugeiconsIcon icon={LockIcon} strokeWidth={2} className="size-5 shrink-0" aria-hidden />
					Password required
				</h2>
				<p className="mt-1.5 text-sm leading-relaxed text-[#3A3F4B]">
					Tell us who you are, then enter the 12-character password sent with the notarized copy to
					open the sealed document, its signing history, signers and certificate of completion. Your
					details are recorded in the document&apos;s access history.
				</p>
				<p className="mt-2 font-mono text-xs font-bold text-[#0B2A68]">{code}</p>
			</div>

			{submitted && (Object.keys(currentErrors).length > 0 || passwordError) ? (
				<IdentityErrorSummary
					errors={currentErrors}
					fieldIds={fieldIds}
					extraItems={passwordError ? [{ id: inputId, label: "Document password" }] : []}
					summaryRef={errorSummaryRef}
				/>
			) : null}

			{serverError ? (
				<div
					role="alert"
					className="flex items-start gap-3 rounded-xl border border-[#F2B2B4] bg-[#FDECEC] px-4 py-3.5 text-sm text-[#7A0D11]"
				>
					<HugeiconsIcon
						icon={Alert02Icon}
						strokeWidth={2}
						className="mt-0.5 size-4 shrink-0 text-[#B3141A]"
						aria-hidden
					/>
					<p className="font-medium">{serverError}</p>
				</div>
			) : null}

			<form
				onSubmit={event => void handleSubmit(event)}
				noValidate
				aria-busy={submitting || undefined}
				className="flex flex-col gap-5"
			>
				<QsignIdentityFields
					value={identity}
					onChange={setIdentity}
					disabled={submitting}
					prefilled={prefilled}
					emailHint="Recorded with your access; no code is sent on this route."
					errors={currentErrors}
					touched={touched}
					submitted={submitted}
					onFieldBlur={markTouched}
					fieldIds={fieldIds}
				/>

				<div className="flex flex-col">
					<Label htmlFor={inputId} className="mb-1.5 text-sm font-bold text-[#0B2A68]">
						Document password <span className="text-[#B3141A]">*</span>
					</Label>
					<div className="relative">
						<Input
							id={inputId}
							type={visible ? "text" : "password"}
							autoComplete="off"
							autoCapitalize="off"
							autoCorrect="off"
							spellCheck={false}
							maxLength={128}
							value={password}
							onChange={event => setPassword(event.target.value)}
							onBlur={() => setPasswordTouched(true)}
							aria-invalid={showPasswordError ? true : undefined}
							aria-describedby={showPasswordError ? errorId : undefined}
							className={cn(
								"sc-focus-ring min-h-12 rounded-xl border bg-white pr-12 font-mono text-[15px] text-[#3A3F4B]",
								showPasswordError ? "border-2 border-[#B3141A]" : "border-[#64748B]"
							)}
							disabled={submitting}
						/>
						<button
							type="button"
							className="sc-focus-ring absolute top-1/2 right-1.5 inline-flex size-9 -translate-y-1/2 items-center justify-center rounded-lg text-[#5B6170] hover:bg-[#EEF1F6] hover:text-[#0B2A68]"
							aria-label={visible ? "Hide password" : "Show password"}
							onClick={() => setVisible(v => !v)}
						>
							<HugeiconsIcon
								icon={visible ? ViewOffIcon : ViewIcon}
								strokeWidth={2}
								className="size-4"
								aria-hidden
							/>
						</button>
					</div>
					{showPasswordError ? (
						<p
							id={errorId}
							role="alert"
							className="mt-1.5 flex items-center gap-1.5 text-[13px] font-semibold text-[#B3141A]"
						>
							<HugeiconsIcon icon={Alert02Icon} strokeWidth={2} className="size-4 shrink-0" aria-hidden />
							<span>{passwordError}</span>
						</p>
					) : null}
				</div>

				<div className="flex flex-col justify-center gap-3 sm:flex-row sm:flex-wrap">
					<button
						type="submit"
						disabled={submitting}
						className="sc-focus-ring inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border-2 border-[#0B2A68] bg-[#0B2A68] px-6 text-[15px] font-bold text-white transition-colors hover:bg-[#082052] disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
					>
						{submitting ? <Spinner className="size-4" /> : null}
						{submitting ? "Checking…" : "Open document"}
					</button>
					{onBack ? (
						<button
							type="button"
							onClick={onBack}
							disabled={submitting}
							className="sc-focus-ring inline-flex min-h-12 w-full items-center justify-center rounded-xl border-2 border-transparent bg-transparent px-4 text-[15px] font-bold text-[#2556D0] underline underline-offset-4 hover:text-[#0B2A68] sm:w-auto"
						>
							Back to options
						</button>
					) : null}
				</div>
			</form>
		</div>
	)
}
