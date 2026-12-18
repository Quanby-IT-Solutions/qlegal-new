"use client"

import * as React from "react"
import {
	Alert02Icon,
	ArrowRight01Icon,
	CheckmarkCircle02Icon,
	InformationCircleIcon,
	Mail01Icon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import type { VerifierCodeRequestResult, VerifierCodeVerifyResult } from "@repo/contracts"

import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/core/components/ui/input-otp"
import { Spinner } from "@/core/components/ui/spinner"
import { cn } from "@/core/lib/utils"

import { DocumentAccessError } from "../lib/document-access-client"
import type { VerificationScanChannel } from "../lib/document-verification-client"
import { formatManilaDateTime } from "../lib/format"
import {
	requestVerifierCode,
	resendVerifierCode,
	verifyVerifierCode,
} from "../lib/verifier-code-client"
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

/**
 * "Choose how to receive your One-Time Password (OTP)": email active, mobile number shown
 * as a visible disabled 48px radio row with a "Coming soon" pill.
 */
function OtpDeliveryChoice() {
	return (
		<fieldset className="flex flex-col gap-2 border-0 p-0">
			<legend className="mb-2 text-sm font-bold text-[#0B2A68]">
				Choose how to receive your One-Time Password (OTP) <span className="text-[#B3141A]">*</span>
			</legend>
			<div className="grid gap-2">
				<label className="flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border border-[#0B2A68] bg-[#F3F6FB] px-3.5 font-semibold text-[#0B2A68]">
					<input type="radio" name="otp-delivery" value="email" checked readOnly className="sr-only" />
					<span
						aria-hidden
						className="inline-flex size-[22px] shrink-0 items-center justify-center rounded-full border-2 border-[#0B2A68]"
					>
						<span className="size-2.5 rounded-full bg-[#0B2A68]" />
					</span>
					<span>Email address</span>
				</label>
				<label
					aria-disabled="true"
					className="flex min-h-12 cursor-not-allowed items-center gap-3 rounded-xl border border-dashed border-[#D6DCE8] bg-[#F9FAFB] px-3.5 font-semibold text-[#6B7280]"
				>
					<input
						type="radio"
						name="otp-delivery"
						value="mobile"
						disabled
						aria-disabled="true"
						className="sr-only"
					/>
					<span
						aria-hidden
						className="inline-flex size-[22px] shrink-0 items-center justify-center rounded-full border-2 border-[#9CA3AF]"
					/>
					<span>Mobile number</span>
					<span className="ml-auto rounded-full bg-[#EEF1F6] px-2.5 py-0.5 text-xs font-bold text-[#5B6170]">
						Coming soon
					</span>
				</label>
			</div>
		</fieldset>
	)
}

interface QsignVerifierCodeFlowProps {
	/** `QS-XXXXX-XXXXX`. */
	code: string
	/** Tier 1 session id, so every code step lands in the same trail session. */
	verificationSessionId: string
	channel: VerificationScanChannel
	onVerified: (result: VerifierCodeVerifyResult) => void
	onCancel: () => void
	/** Switch to the parties' document password instead (legacy packages only). */
	onUsePassword?: () => void
}

function errorMessage(error: unknown, fallback: string): string {
	return error instanceof Error && error.message ? error.message : fallback
}

function useSecondsUntil(iso: string | null): number {
	const [now, setNow] = React.useState(() => Date.now())
	React.useEffect(() => {
		if (!iso) return
		setNow(Date.now())
		const timer = window.setInterval(() => setNow(Date.now()), 1000)
		return () => window.clearInterval(timer)
	}, [iso])
	if (!iso) return 0
	return Math.max(0, Math.ceil((new Date(iso).getTime() - now) / 1000))
}

function formatMmSs(totalSeconds: number): string {
	const clamped = Math.max(0, totalSeconds)
	const minutes = Math.floor(clamped / 60)
	const seconds = clamped % 60
	return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`
}

function formatResendTimer(totalSeconds: number): string {
	const clamped = Math.max(0, totalSeconds)
	const minutes = Math.floor(clamped / 60)
	const seconds = clamped % 60
	return `${minutes}:${String(seconds).padStart(2, "0")}`
}

/**
 * Tier 2 of the SC QR Verification V3 flow (Screens 3 & 4):
 * - Screen 3: "Verify Your Identity" form with full multi-field validation & error summary.
 * - Screen 4: "One-Time Password Sent" with live 05:00 countdown, 6-digit OTP boxes (paste-only
 *   auto-submit), 60s resend cooldown with accessible announcements, and 4 SC reminders.
 */
export function QsignVerifierCodeFlow({
	code,
	verificationSessionId,
	channel,
	onVerified,
	onCancel,
	onUsePassword,
}: QsignVerifierCodeFlowProps) {
	const baseId = React.useId()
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
	const [submitted, setSubmitted] = React.useState(false)
	const [touched, setTouched] = React.useState<Partial<Record<IdentityFieldKey, boolean>>>({})
	const errorSummaryRef = React.useRef<HTMLDivElement>(null)

	const [sent, setSent] = React.useState<VerifierCodeRequestResult | null>(null)
	const [otp, setOtp] = React.useState("")
	const [busy, setBusy] = React.useState<"send" | "resend" | "verify" | null>(null)
	const [error, setError] = React.useState<string | null>(null)
	const [errorCode, setErrorCode] = React.useState<string | null>(null)
	const [notice, setNotice] = React.useState<string | null>(null)
	const [resendAnnouncement, setResendAnnouncement] = React.useState("")

	const resendIn = useSecondsUntil(sent?.resendAvailableAt ?? null)
	const expiresIn = useSecondsUntil(sent?.expiresAt ?? null)
	const isExpired = Boolean(sent && (expiresIn === 0 || errorCode === "CODE_EXPIRED"))
	const isLocked = errorCode === "TOO_MANY_ATTEMPTS"

	// Announce resend cooldown start and completion only (never every second).
	const prevResendIn = React.useRef<number>(0)
	React.useEffect(() => {
		if (!sent) {
			prevResendIn.current = 0
			return
		}
		if (resendIn > 0 && prevResendIn.current === 0) {
			setResendAnnouncement(`Resend OTP available in ${resendIn} seconds.`)
		} else if (resendIn === 0 && prevResendIn.current > 0) {
			setResendAnnouncement("Resend OTP is now available.")
		}
		prevResendIn.current = resendIn
	}, [resendIn, sent])

	const currentErrors = React.useMemo(() => identityErrors(identity), [identity])

	const markTouched = React.useCallback((field: IdentityFieldKey) => {
		setTouched(prev => (prev[field] ? prev : { ...prev, [field]: true }))
	}, [])

	async function handleSend(event: React.FormEvent) {
		event.preventDefault()
		setSubmitted(true)
		if (Object.keys(currentErrors).length > 0) {
			setError(null)
			setErrorCode(null)
			requestAnimationFrame(() => errorSummaryRef.current?.focus())
			return
		}
		setBusy("send")
		setError(null)
		setErrorCode(null)
		try {
			const result = await requestVerifierCode(
				code,
				{ verificationSessionId, ...identityInput(identity) },
				channel
			)
			setSent(result)
			setOtp("")
			setNotice(null)
		} catch (e) {
			setError(errorMessage(e, "We could not send the code. Try again."))
			setErrorCode(e instanceof DocumentAccessError ? e.code : null)
		} finally {
			setBusy(null)
		}
	}

	async function handleResend() {
		if (!sent) return
		setBusy("resend")
		setError(null)
		setErrorCode(null)
		try {
			const result = await resendVerifierCode(code, sent.requestId, channel)
			setSent(result)
			setOtp("")
			setNotice(`A new code was sent to ${result.maskedEmail}. Earlier codes no longer work.`)
		} catch (e) {
			setError(errorMessage(e, "We could not resend the code. Try again."))
			setErrorCode(e instanceof DocumentAccessError ? e.code : null)
		} finally {
			setBusy(null)
		}
	}

	const submitVerify = React.useCallback(
		async (codeToCheck: string) => {
			if (!sent || codeToCheck.length !== 6 || busy !== null) return
			setBusy("verify")
			setError(null)
			setErrorCode(null)
			try {
				onVerified(await verifyVerifierCode(code, sent.requestId, codeToCheck, channel))
			} catch (e) {
				setError(errorMessage(e, "We could not check the code. Try again."))
				setErrorCode(e instanceof DocumentAccessError ? e.code : null)
				setOtp("")
			} finally {
				setBusy(null)
			}
		},
		[busy, channel, code, onVerified, sent]
	)

	function handleVerify(event: React.FormEvent) {
		event.preventDefault()
		void submitVerify(otp)
	}

	function handleOtpPaste(event: React.ClipboardEvent<HTMLDivElement>) {
		const pasted = event.clipboardData.getData("text").replace(/\D/g, "")
		if (pasted.length === 6 && !isExpired && !isLocked && busy === null) {
			event.preventDefault()
			setOtp(pasted)
			void submitVerify(pasted)
		}
	}

	if (!sent) {
		/* Screen 3: Tier 2 Verify Your Identity */
		return (
			<div className="flex flex-col gap-5">
				<div className="rounded-xl bg-[#F3F6FB] px-5 py-4 text-center">
					<h2
						data-panel-heading
						tabIndex={-1}
						className="sc-focus-ring flex items-center justify-center gap-2.5 text-[22px] font-bold text-[#0B2A68] outline-none"
					>
						<span
							aria-hidden
							className="inline-flex size-7 shrink-0 items-center justify-center rounded-full bg-[#0B2A68] text-sm font-extrabold text-white"
						>
							!
						</span>
						Verify Your Identity
					</h2>
					<p className="mt-1.5 text-sm leading-relaxed text-[#3A3F4B]">
						To protect the confidentiality of the electronic notarized document, please provide your
						email address or mobile number to receive a one-time access code.
					</p>
				</div>

				{submitted && Object.keys(currentErrors).length > 0 ? (
					<IdentityErrorSummary
						errors={currentErrors}
						fieldIds={fieldIds}
						summaryRef={errorSummaryRef}
					/>
				) : null}

				{error ? (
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
						<div>
							<p className="font-bold text-[#B3141A]">We could not send the code</p>
							<p className="mt-0.5">{error}</p>
						</div>
					</div>
				) : null}

				<form
					className="flex flex-col gap-5"
					onSubmit={event => void handleSend(event)}
					noValidate
					aria-busy={busy === "send" || undefined}
				>
					<QsignIdentityFields
						value={identity}
						onChange={setIdentity}
						disabled={busy !== null}
						prefilled={prefilled}
						beforeEmail={<OtpDeliveryChoice />}
						emailHint="The code is sent to this email and is valid for 5 minutes."
						errors={currentErrors}
						touched={touched}
						submitted={submitted}
						onFieldBlur={markTouched}
						fieldIds={fieldIds}
					/>

					<p className="text-[13px] leading-relaxed text-[#5B6170]">
						Your name, access type and email are recorded in the document&apos;s verification trail,
						and the principal(s) are emailed when you open it.
					</p>

					<div className="flex flex-col justify-center gap-3 sm:flex-row sm:flex-wrap">
						<button
							type="submit"
							disabled={busy !== null}
							className="sc-focus-ring inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border-2 border-[#0B2A68] bg-[#0B2A68] px-6 text-[15px] font-bold text-white transition-colors hover:bg-[#082052] disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
						>
							{busy === "send" ? <Spinner className="size-4" /> : null}
							{busy === "send" ? "Sending…" : "Send Access Code"}
							{busy !== "send" ? (
								<HugeiconsIcon icon={ArrowRight01Icon} strokeWidth={2} className="size-4" aria-hidden />
							) : null}
						</button>
						<button
							type="button"
							onClick={onCancel}
							disabled={busy !== null}
							className="sc-focus-ring inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border-2 border-[#0B2A68] bg-white px-6 text-[15px] font-bold text-[#0B2A68] transition-colors hover:bg-[#EEF1F6] disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
						>
							Back to verification
						</button>
					</div>

					{onUsePassword ? (
						<p className="text-center text-[13px] text-[#5B6170]">
							<button
								type="button"
								className="sc-focus-ring font-semibold text-[#2556D0] underline underline-offset-4"
								onClick={onUsePassword}
							>
								Have the document password? Open with password instead
							</button>
							<span className="mt-0.5 block text-[11px] text-[#5B6170]">
								(legacy packages only)
							</span>
						</p>
					) : null}
				</form>
			</div>
		)
	}

	/* Screen 4: One-Time Password Sent */
	return (
		<div className="flex flex-col">
			{/* Top Envelope Panel */}
			<div className="rounded-xl bg-[#F3F6FB] px-5 py-5 text-center">
				<div className="mb-2 flex justify-center" aria-hidden>
					<svg
						width="56"
						height="56"
						viewBox="0 0 24 24"
						fill="none"
						stroke="#0B2A68"
						strokeWidth="1.6"
					>
						<rect x="2" y="5" width="17" height="13" rx="2" />
						<path d="m2 7 8.5 6L19 7" />
						<circle cx="19" cy="17" r="4.5" fill="#1B7A3A" stroke="#fff" />
						<path d="m17 17 1.5 1.5 2.5-3" stroke="#fff" />
					</svg>
				</div>
				<h2
					data-panel-heading
					tabIndex={-1}
					className="sc-focus-ring text-[22px] font-bold text-[#0B2A68] outline-none"
				>
					One-Time Password Sent
				</h2>
				<p className="mt-1 text-sm text-[#3A3F4B]">A six-digit access code has been sent to</p>
			</div>

			{/* Masked Destination */}
			<div className="mt-3 flex items-center justify-center gap-2.5 rounded-xl bg-[#F3F6FB] px-4 py-3.5 text-lg font-bold text-[#0B2A68]">
				<HugeiconsIcon icon={Mail01Icon} strokeWidth={2} className="size-5 shrink-0" aria-hidden />
				<span className="break-all">{sent.maskedEmail}</span>
			</div>
			<p className="mt-1.5 text-center text-[13px] text-[#5B6170]">
				<button
					type="button"
					disabled={busy !== null}
					onClick={() => {
						setSent(null)
						setOtp("")
						setError(null)
						setErrorCode(null)
						setNotice(null)
					}}
					className="sc-focus-ring font-semibold text-[#2556D0] underline underline-offset-4"
				>
					Wrong email? Change your details
				</button>
			</p>

			{/* Resend Notice */}
			{notice && !error && !isExpired ? (
				<div
					role="status"
					className="mt-4 flex items-start gap-3 rounded-xl border border-[#BFD0FF] bg-[#EAF0FF] px-4 py-3 text-sm text-[#0B2A68]"
				>
					<HugeiconsIcon
						icon={CheckmarkCircle02Icon}
						strokeWidth={2}
						className="mt-0.5 size-4 shrink-0 text-[#0B2A68]"
						aria-hidden
					/>
					<p className="font-medium">{notice}</p>
				</div>
			) : null}

			{/* Expired or Locked Banner */}
			{isExpired ? (
				<div
					role="alert"
					className="mt-4 flex items-start gap-3 rounded-xl border border-[#F2B2B4] bg-[#FDECEC] px-4 py-3.5 text-sm text-[#7A0D11]"
				>
					<HugeiconsIcon
						icon={Alert02Icon}
						strokeWidth={2}
						className="mt-0.5 size-4 shrink-0 text-[#B3141A]"
						aria-hidden
					/>
					<div>
						<p className="font-bold text-[#B3141A]">This code has expired</p>
						<p className="mt-0.5">Send a new code to the same email.</p>
					</div>
				</div>
			) : isLocked ? (
				<div
					role="alert"
					className="mt-4 flex items-start gap-3 rounded-xl border border-[#F2B2B4] bg-[#FDECEC] px-4 py-3.5 text-sm text-[#7A0D11]"
				>
					<HugeiconsIcon
						icon={Alert02Icon}
						strokeWidth={2}
						className="mt-0.5 size-4 shrink-0 text-[#B3141A]"
						aria-hidden
					/>
					<div>
						<p className="font-bold text-[#B3141A]">Too many code attempts</p>
						<p className="mt-0.5">{error ?? "Try again in 15 minutes, or send a new code."}</p>
					</div>
				</div>
			) : null}

			{/* OTP Input + Live 05:00 Countdown */}
			<form
				className="mt-5 flex flex-col items-center"
				onSubmit={handleVerify}
				aria-busy={busy === "verify" || undefined}
			>
				<div className="text-center">
					<p className="text-sm font-bold tracking-[0.06em] text-[#0B2A68]">
						ENTER ONE-TIME PASSWORD
					</p>
					<p className="mt-1 text-[13px] text-[#5B6170]">
						{isExpired ? (
							<span className="font-semibold text-[#B3141A]">Code expired (00:00)</span>
						) : (
							<>
								Valid for{" "}
								<strong className="font-bold text-[#0B2A68] tabular-nums">
									{formatMmSs(expiresIn)}
								</strong>{" "}
								(until {formatManilaDateTime(sent.expiresAt)})
							</>
						)}
					</p>
				</div>

				<div className="mt-3.5 mb-2" onPaste={handleOtpPaste}>
					<InputOTP
						maxLength={6}
						value={otp}
						onChange={value => {
							setOtp(value.replace(/\D/g, ""))
							if (error && !isLocked && !isExpired) {
								setError(null)
								setErrorCode(null)
							}
						}}
						pattern="^[0-9]*$"
						inputMode="numeric"
						autoComplete="one-time-code"
						aria-label="6-digit code"
						disabled={isExpired || isLocked || busy !== null}
						autoFocus
					>
						<InputOTPGroup className="gap-1.5 sm:gap-2.5">
							{[0, 1, 2, 3, 4, 5].map(index => (
								<InputOTPSlot
									key={index}
									index={index}
									className={cn(
										"h-[54px] w-[44px] rounded-xl border bg-white text-[22px] font-bold text-[#0B2A68] first:rounded-xl last:rounded-xl sm:h-[60px] sm:w-[52px] sm:text-[26px]",
										error && !isExpired
											? "border-2 border-[#B3141A]"
											: "border-[#64748B] data-[active=true]:border-2 data-[active=true]:border-[#2F6BFF] data-[active=true]:ring-[3px] data-[active=true]:ring-[#2F6BFF]/25"
									)}
								/>
							))}
						</InputOTPGroup>
					</InputOTP>
				</div>

				{/* Wrong Code Error */}
				{error && !isExpired && !isLocked ? (
					<p
						role="alert"
						className="mt-1 flex items-center justify-center gap-1.5 text-[13px] font-semibold text-[#B3141A]"
					>
						<HugeiconsIcon
							icon={Alert02Icon}
							strokeWidth={2}
							className="size-4 shrink-0"
							aria-hidden
						/>
						<span>{error}</span>
					</p>
				) : null}

				{/* Resend Line */}
				<p className="mt-2.5 text-center text-sm text-[#3A3F4B]">
					Did not receive the code?{" "}
					<button
						type="button"
						onClick={() => void handleResend()}
						disabled={resendIn > 0 || busy !== null}
						className={cn(
							"sc-focus-ring inline-flex items-center gap-1 font-bold underline-offset-4",
							resendIn > 0 || busy !== null
								? "cursor-not-allowed text-[#5B6170] no-underline"
								: "text-[#2556D0] underline hover:text-[#0B2A68]"
						)}
					>
						{busy === "resend" ? <Spinner className="size-3.5" /> : null}
						<span>Resend OTP</span>
						{resendIn > 0 ? (
							<span className="font-medium text-[#5B6170] tabular-nums" aria-hidden="true">
								in {formatResendTimer(resendIn)}
							</span>
						) : null}
					</button>
				</p>
				<span className="sr-only" aria-live="polite">
					{resendAnnouncement}
				</span>

				{/* Primary Action */}
				<div className="mt-5 flex w-full flex-col justify-center gap-3 sm:flex-row sm:flex-wrap">
					{isExpired ? (
						<button
							type="button"
							onClick={() => void handleResend()}
							disabled={busy !== null || resendIn > 0}
							className="sc-focus-ring inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border-2 border-[#0B2A68] bg-[#0B2A68] px-6 text-[15px] font-bold text-white transition-colors hover:bg-[#082052] disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
						>
							{busy === "resend" ? <Spinner className="size-4" /> : null}
							Send a new code
						</button>
					) : (
						<>
							<button
								type="submit"
								disabled={otp.length !== 6 || busy !== null || isLocked}
								aria-disabled={isLocked || undefined}
								className={cn(
									"sc-focus-ring inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border-2 px-6 text-[15px] font-bold transition-colors sm:w-auto",
									isLocked
										? "cursor-not-allowed border-[#E5E7EB] bg-[#E5E7EB] text-[#6B7280]"
										: "border-[#0B2A68] bg-[#0B2A68] text-white hover:bg-[#082052] disabled:cursor-not-allowed disabled:opacity-60"
								)}
							>
								{busy === "verify" ? <Spinner className="size-4" /> : null}
								{busy === "verify" ? "Checking…" : "Verify Access Code"}
								{busy !== "verify" ? (
									<HugeiconsIcon
										icon={ArrowRight01Icon}
										strokeWidth={2}
										className="size-4"
										aria-hidden
									/>
								) : null}
							</button>
							{isLocked ? (
								<button
									type="button"
									onClick={() => void handleResend()}
									disabled={busy !== null || resendIn > 0}
									className="sc-focus-ring inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border-2 border-[#0B2A68] bg-white px-6 text-[15px] font-bold text-[#0B2A68] transition-colors hover:bg-[#EEF1F6] disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
								>
									Resend OTP
								</button>
							) : null}
						</>
					)}
				</div>
			</form>

			{/* 4 SC Reminders */}
			<div className="mt-6 rounded-xl bg-[#F3F6FB] px-5 py-4 text-sm text-[#3A3F4B]">
				<p className="flex items-center gap-1.5 font-bold text-[#0B2A68]">
					<HugeiconsIcon
						icon={InformationCircleIcon}
						strokeWidth={2}
						className="size-4 shrink-0"
						aria-hidden
					/>
					Reminders:
				</p>
				<ol className="mt-2 list-decimal space-y-1.5 pl-5 leading-relaxed">
					<li>This OTP is valid for 5 minutes.</li>
					<li>Each access to the document is recorded.</li>
					<li>
						For other concerns, please contact the Electronic Notary Facility (ENF) Provider through{" "}
						<a
							href="mailto:support@notario.ph"
							className="sc-focus-ring font-semibold text-[#2556D0] underline underline-offset-2"
						>
							support@notario.ph
						</a>
						.
					</li>
					<li>The Principal(s) will be notified by email when you open the document.</li>
				</ol>
			</div>

			{/* Session ID & Cancel */}
			<p className="mt-4 text-center text-[13px] text-[#5B6170]">
				Verification session{" "}
				<span className="rounded-md border border-[#D6DCE8] bg-white px-1.5 py-0.5 font-mono font-bold text-[#0B2A68]">
					{sent.verificationSessionId}
				</span>{" "}
				·{" "}
				<button
					type="button"
					onClick={onCancel}
					disabled={busy !== null}
					className="sc-focus-ring font-semibold text-[#2556D0] underline underline-offset-4"
				>
					Cancel
				</button>
			</p>
		</div>
	)
}
