"use client"

import * as React from "react"
import { Mail01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import type { VerifierCodeRequestResult, VerifierCodeVerifyResult } from "@repo/contracts"

import { Alert, AlertDescription } from "@/core/components/ui/alert"
import { Button } from "@/core/components/ui/button"
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/core/components/ui/card"
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/core/components/ui/input-otp"
import { Spinner } from "@/core/components/ui/spinner"
import { cn } from "@/core/lib/utils"

import type { VerificationScanChannel } from "../lib/document-verification-client"
import { formatManilaDateTime } from "../lib/format"
import {
	requestVerifierCode,
	resendVerifierCode,
	verifyVerifierCode,
} from "../lib/verifier-code-client"
import {
	EMPTY_IDENTITY,
	identityInput,
	identityProblem,
	QsignIdentityFields,
	useSignedInIdentityPrefill,
	type IdentityDraft,
} from "./qsign-identity-fields"
import { BackToViewOptions } from "./qsign-view-document-options"

/**
 * "Choose how to receive your OTP": email only for now. Mobile (SMS) is shown so the form
 * matches the SC layout, but cannot be picked until an SMS sender exists.
 */
function OtpDeliveryChoice() {
	return (
		<fieldset className="flex flex-col gap-2">
			<legend className="mb-2 text-sm font-medium">Choose how to receive your code</legend>
			<div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Code delivery">
				<Button type="button" size="sm" role="radio" aria-checked variant="default">
					Email address
				</Button>
				<Button
					type="button"
					size="sm"
					role="radio"
					aria-checked={false}
					variant="outline"
					disabled
					title="Mobile number delivery is not available yet"
				>
					Mobile number (not available yet)
				</Button>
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
		const timer = window.setInterval(() => setNow(Date.now()), 1000)
		return () => window.clearInterval(timer)
	}, [iso])
	if (!iso) return 0
	return Math.max(0, Math.ceil((new Date(iso).getTime() - now) / 1000))
}

/**
 * Tier 2 of the SC QR Verification V3 flow: the verifier fills in "Verify Your Identity"
 * (access type, organization or agency, given / middle / surname, email, confirmation), receives a 6-digit code by email (valid 72 hours,
 * 5 tries, Resend after a short cooldown) and a correct code opens the sealed document.
 */
export function QsignVerifierCodeFlow({
	code,
	verificationSessionId,
	channel,
	onVerified,
	onCancel,
	onUsePassword,
}: QsignVerifierCodeFlowProps) {
	const [identity, setIdentity] = React.useState<IdentityDraft>(EMPTY_IDENTITY)
	const prefilled = useSignedInIdentityPrefill(setIdentity)
	const [sent, setSent] = React.useState<VerifierCodeRequestResult | null>(null)
	const [otp, setOtp] = React.useState("")
	const [busy, setBusy] = React.useState<"send" | "resend" | "verify" | null>(null)
	const [error, setError] = React.useState<string | null>(null)
	const [notice, setNotice] = React.useState<string | null>(null)
	const resendIn = useSecondsUntil(sent?.resendAvailableAt ?? null)

	async function handleSend(event: React.FormEvent) {
		event.preventDefault()
		const problem = identityProblem(identity)
		if (problem) {
			setError(problem)
			return
		}
		setBusy("send")
		setError(null)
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
		} finally {
			setBusy(null)
		}
	}

	async function handleResend() {
		if (!sent) return
		setBusy("resend")
		setError(null)
		try {
			const result = await resendVerifierCode(code, sent.requestId, channel)
			setSent(result)
			setOtp("")
			setNotice(`A new code was sent to ${result.maskedEmail}. Earlier codes no longer work.`)
		} catch (e) {
			setError(errorMessage(e, "We could not resend the code. Try again."))
		} finally {
			setBusy(null)
		}
	}

	async function handleVerify(event: React.FormEvent) {
		event.preventDefault()
		if (!sent || otp.length !== 6) return
		setBusy("verify")
		setError(null)
		try {
			onVerified(await verifyVerifierCode(code, sent.requestId, otp, channel))
		} catch (e) {
			setError(errorMessage(e, "We could not check the code. Try again."))
			setOtp("")
		} finally {
			setBusy(null)
		}
	}

	return (
		<Card className="mx-auto w-full max-w-xl">
			<CardHeader className="gap-2">
				<BackToViewOptions onClick={onCancel} disabled={busy !== null} />
				<CardTitle
					data-panel-heading
					tabIndex={-1}
					className="flex items-center gap-2 outline-none"
				>
					<HugeiconsIcon icon={Mail01Icon} strokeWidth={2} className="size-5" aria-hidden />
					Verify your identity
				</CardTitle>
				<CardDescription>
					{sent
						? `Enter the 6-digit code sent to ${sent.maskedEmail}.`
						: "Access authorization: tell us who you are. We will email you a one-time code that opens the sealed document (PDF); your details are recorded and the document's principal is told when you view it."}
				</CardDescription>
			</CardHeader>
			<CardContent className="flex flex-col gap-4">
				{error ? (
					<Alert variant="destructive">
						<AlertDescription>{error}</AlertDescription>
					</Alert>
				) : null}
				{notice && !error ? (
					<Alert>
						<AlertDescription>{notice}</AlertDescription>
					</Alert>
				) : null}

				{!sent ? (
					<form className="flex flex-col gap-4" onSubmit={event => void handleSend(event)}>
						<QsignIdentityFields
							value={identity}
							onChange={setIdentity}
							disabled={busy !== null}
							prefilled={prefilled}
							beforeEmail={<OtpDeliveryChoice />}
							emailHint="The code is sent to this email and is valid for 72 hours."
						/>
						<div className="flex flex-wrap items-center gap-2">
							<Button type="submit" disabled={busy !== null}>
								{busy === "send" ? <Spinner /> : null}
								Send access code
							</Button>
							<Button type="button" variant="ghost" onClick={onCancel} disabled={busy !== null}>
								Cancel
							</Button>
						</div>
						{onUsePassword ? (
							<button
								type="button"
								className="text-muted-foreground self-start text-xs underline underline-offset-2"
								onClick={onUsePassword}
							>
								Have the document password? Open with password instead
							</button>
						) : null}
					</form>
				) : (
					<form className="flex flex-col gap-4" onSubmit={event => void handleVerify(event)}>
						<InputOTP
							maxLength={6}
							value={otp}
							onChange={value => setOtp(value.replace(/\D/g, ""))}
							pattern="^[0-9]*$"
							aria-label="6-digit code"
							autoFocus
						>
							<InputOTPGroup>
								{[0, 1, 2, 3, 4, 5].map(index => (
									<InputOTPSlot key={index} index={index} className="size-10 text-base" />
								))}
							</InputOTPGroup>
						</InputOTP>
						<p className="text-muted-foreground text-xs">
							Valid until {formatManilaDateTime(sent.expiresAt)}. Verification session{" "}
							<span className="font-mono">{sent.verificationSessionId}</span>.
						</p>
						<div className="flex flex-wrap items-center gap-2">
							<Button type="submit" disabled={otp.length !== 6 || busy !== null}>
								{busy === "verify" ? <Spinner /> : null}
								View document
							</Button>
							<Button
								type="button"
								variant="outline"
								onClick={() => void handleResend()}
								disabled={resendIn > 0 || busy !== null}
								className={cn(resendIn > 0 && "tabular-nums")}
							>
								{busy === "resend" ? <Spinner /> : null}
								{resendIn > 0 ? `Resend in ${resendIn}s` : "Resend code"}
							</Button>
							<Button type="button" variant="ghost" onClick={onCancel} disabled={busy !== null}>
								Cancel
							</Button>
						</div>
					</form>
				)}
			</CardContent>
		</Card>
	)
}
