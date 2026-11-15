"use client"

import * as React from "react"
import { Mail01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import type {
	VerifierCodeRequestResult,
	VerifierCodeVerifyResult,
	VerifierType,
} from "@repo/contracts"

import { Alert, AlertDescription } from "@/core/components/ui/alert"
import { Button } from "@/core/components/ui/button"
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/core/components/ui/card"
import { Checkbox } from "@/core/components/ui/checkbox"
import { Input } from "@/core/components/ui/input"
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/core/components/ui/input-otp"
import { Label } from "@/core/components/ui/label"
import { Spinner } from "@/core/components/ui/spinner"
import { cn } from "@/core/lib/utils"

import type { VerificationScanChannel } from "../lib/document-verification-client"
import { formatManilaDateTime } from "../lib/format"
import {
	requestVerifierCode,
	resendVerifierCode,
	verifyVerifierCode,
} from "../lib/verifier-code-client"
import { BackToViewOptions } from "./qsign-view-document-options"

const VERIFIER_TYPES: Array<{ value: VerifierType; label: string }> = [
	{ value: "private_individual", label: "Private Individual" },
	{ value: "company", label: "Company" },
	{ value: "government_agency", label: "Government Agency" },
]

interface QsignVerifierCodeFlowProps {
	/** `QS-XXXXX-XXXXX`. */
	code: string
	/** Tier 1 session id, so every code step lands in the same trail session. */
	verificationSessionId: string
	channel: VerificationScanChannel
	onVerified: (result: VerifierCodeVerifyResult) => void
	onCancel: () => void
	/** Switch to the parties' document password instead. */
	onUsePassword: () => void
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
 * Tier 2 of the SC QR Verification V3 flow: the verifier says who they are (type, full
 * name, email, accuracy attestation), receives a 6-digit code by email (valid 72 hours,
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
	const [verifierType, setVerifierType] = React.useState<VerifierType | null>(null)
	const [fullName, setFullName] = React.useState("")
	const [email, setEmail] = React.useState("")
	const [attest, setAttest] = React.useState(false)
	const [sent, setSent] = React.useState<VerifierCodeRequestResult | null>(null)
	const [otp, setOtp] = React.useState("")
	const [busy, setBusy] = React.useState<"send" | "resend" | "verify" | null>(null)
	const [error, setError] = React.useState<string | null>(null)
	const [notice, setNotice] = React.useState<string | null>(null)
	const nameId = React.useId()
	const emailId = React.useId()
	const attestId = React.useId()
	const resendIn = useSecondsUntil(sent?.resendAvailableAt ?? null)

	const canSend =
		verifierType !== null && fullName.trim().length >= 2 && /.+@.+\..+/.test(email.trim()) && attest

	async function handleSend(event: React.FormEvent) {
		event.preventDefault()
		if (!canSend || !verifierType) return
		setBusy("send")
		setError(null)
		try {
			const result = await requestVerifierCode(
				code,
				{
					verificationSessionId,
					verifierType,
					fullName: fullName.trim(),
					email: email.trim(),
					attest: true,
				},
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
					Verify with an email code
				</CardTitle>
				<CardDescription>
					{sent
						? `Enter the 6-digit code sent to ${sent.maskedEmail}.`
						: "Tell us who you are. We will email you a one-time code that opens the sealed document (PDF); the document's principal is told when you view it."}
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
						<fieldset className="flex flex-col gap-2">
							<legend className="mb-2 text-sm font-medium">I am verifying as</legend>
							<div className="flex flex-wrap gap-1.5" role="group" aria-label="Verifier type">
								{VERIFIER_TYPES.map(option => (
									<Button
										key={option.value}
										type="button"
										size="sm"
										variant={verifierType === option.value ? "default" : "outline"}
										aria-pressed={verifierType === option.value}
										onClick={() => setVerifierType(option.value)}
									>
										{option.label}
									</Button>
								))}
							</div>
						</fieldset>
						<div className="flex flex-col gap-2">
							<Label htmlFor={nameId}>Full name</Label>
							<Input
								id={nameId}
								autoComplete="name"
								maxLength={120}
								value={fullName}
								onChange={event => setFullName(event.target.value)}
							/>
						</div>
						<div className="flex flex-col gap-2">
							<Label htmlFor={emailId}>Email</Label>
							<Input
								id={emailId}
								type="email"
								autoComplete="email"
								maxLength={254}
								value={email}
								onChange={event => setEmail(event.target.value)}
							/>
							<p className="text-muted-foreground text-xs">
								The code is sent by email only and is valid for 72 hours.
							</p>
						</div>
						<div className="flex items-start gap-2">
							<Checkbox
								id={attestId}
								checked={attest}
								onCheckedChange={checked => setAttest(checked === true)}
								className="mt-0.5"
							/>
							<Label htmlFor={attestId} className="text-sm leading-snug font-normal">
								I confirm that the information I provided is true and accurate, and that I am
								viewing this document for a legitimate verification purpose.
							</Label>
						</div>
						<div className="flex flex-wrap items-center gap-2">
							<Button type="submit" disabled={!canSend || busy !== null}>
								{busy === "send" ? <Spinner /> : null}
								Send code
							</Button>
							<Button type="button" variant="ghost" onClick={onCancel} disabled={busy !== null}>
								Cancel
							</Button>
						</div>
						<button
							type="button"
							className="text-muted-foreground self-start text-xs underline underline-offset-2"
							onClick={onUsePassword}
						>
							Have the document password? Open with password instead
						</button>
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
