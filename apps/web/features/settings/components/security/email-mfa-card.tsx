"use client"

import * as React from "react"
import { Alert02Icon, SecurityCheckIcon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { toast } from "sonner"

import {
	AlertDialog,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
} from "@/core/components/ui/alert-dialog"
import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/core/components/ui/input-otp"
import { Switch } from "@/core/components/ui/switch"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { readOrpcErrorInfo } from "@/features/enp-commission-certificate/lib/orpc-error-info"
import {
	useEmailMfaPreferenceQuery,
	useRequestStepUpOtpMutation,
	useSetEmailMfaPreferenceMutation,
	useVerifyStepUpOtpMutation,
} from "@/features/settings/api/settings.hooks"

import { SecurityCardSkeleton, SecurityLoadError, SecuritySection } from "./security-parts"

type Step = { kind: "idle" } | { kind: "confirm-off" } | { kind: "code"; target: boolean }

const CODE_ERROR = "That code is wrong or expired. Check the latest email or send a new code."

function useCountdown(untilIso: string | null): number {
	const [now, setNow] = React.useState(() => Date.now())
	React.useEffect(() => {
		if (!untilIso) return
		const t = window.setInterval(() => setNow(Date.now()), 1000)
		return () => window.clearInterval(t)
	}, [untilIso])
	return untilIso ? Math.max(0, Math.ceil((new Date(untilIso).getTime() - now) / 1000)) : 0
}

function formatMmSs(totalSeconds: number): string {
	const m = Math.floor(totalSeconds / 60)
	const s = totalSeconds % 60
	return `${m}:${String(s).padStart(2, "0")}`
}

/** T-008 design §4A.4 card 2 and §4A.5 states. Email codes are the only second factor. */
export function EmailMfaCard({ email }: { email: string }) {
	const preference = useEmailMfaPreferenceQuery()
	const setPreference = useSetEmailMfaPreferenceMutation()
	const requestCode = useRequestStepUpOtpMutation()
	const verifyCode = useVerifyStepUpOtpMutation()
	const [step, setStep] = React.useState<Step>({ kind: "idle" })
	const [otp, setOtp] = React.useState("")
	const [codeError, setCodeError] = React.useState<string | null>(null)
	const [resendAt, setResendAt] = React.useState<string | null>(null)
	const [expiresAt, setExpiresAt] = React.useState<string | null>(null)
	const resendIn = useCountdown(resendAt)
	// Ticks with the same clock as the resend countdown instead of reading Date.now() in render.
	const expiresIn = useCountdown(expiresAt)
	const expiresMinutes = expiresAt ? Math.max(1, Math.round(expiresIn / 60)) : null

	const enabled = preference.data?.enabled ?? false

	const sendCode = (target: boolean, resend = false) => {
		requestCode.mutate(resend ? { resend: true } : undefined, {
			onSuccess: result => {
				setResendAt(result.resendAvailableAt)
				setExpiresAt(result.expiresAt)
				setOtp("")
				setCodeError(null)
				setStep({ kind: "code", target })
			},
			onError: error => toast.error(getOrpcMutationErrorMessage(error)),
		})
	}

	const cancel = () => {
		setStep({ kind: "idle" })
		setOtp("")
		setCodeError(null)
	}

	const verifyAndApply = (target: boolean) => {
		setCodeError(null)
		verifyCode.mutate(otp, {
			onSuccess: () => {
				setPreference.mutate(
					{ enabled: target },
					{
						onSuccess: () => {
							cancel()
							if (target) {
								toast.success("Two-step verification is on", {
									description: "We'll email a code when you sign in on a new device.",
								})
							} else {
								toast.success("Two-step verification is off")
							}
						},
						onError: error => {
							const { data } = readOrpcErrorInfo(error)
							setCodeError(
								data?.reason === "verify_first" ? CODE_ERROR : getOrpcMutationErrorMessage(error)
							)
						},
					}
				)
			},
			onError: error => {
				const { code } = readOrpcErrorInfo(error)
				setCodeError(code === "TOO_MANY_REQUESTS" ? getOrpcMutationErrorMessage(error) : CODE_ERROR)
			},
		})
	}

	const pending = verifyCode.isPending || setPreference.isPending

	return (
		<SecuritySection
			id="security-mfa"
			icon={SecurityCheckIcon}
			title="Two-step verification"
			description="We email you a 6-digit code when you sign in on a new device."
		>
			{preference.isPending ? (
				<SecurityCardSkeleton label="Loading your security settings" />
			) : preference.isError ? (
				<SecurityLoadError
					title="Couldn't load two-step verification."
					onRetry={() => void preference.refetch()}
				/>
			) : (
				<div className="space-y-4">
					{!enabled && step.kind !== "code" ? (
						<div className="flex gap-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
							<HugeiconsIcon icon={Alert02Icon} strokeWidth={2} aria-hidden />
							<div>
								<p className="font-medium">Two-step verification is off.</p>
								<p>
									Your account can open professional records and staff QChat. Turn it on so a
									password alone can&apos;t get in.
								</p>
							</div>
						</div>
					) : null}
					<div className="flex flex-wrap items-center gap-3">
						<span className="text-sm font-medium">Email codes</span>
						<Badge variant={enabled ? "default" : "secondary"}>{enabled ? "On" : "Off"}</Badge>
						<div className="ml-auto">
							{enabled ? (
								<Switch
									checked
									aria-label="Two-step verification"
									disabled={step.kind !== "idle" || requestCode.isPending}
									onCheckedChange={next => {
										if (!next) setStep({ kind: "confirm-off" })
									}}
								/>
							) : step.kind === "idle" ? (
								<Button
									type="button"
									className="h-11 sm:h-9"
									disabled={requestCode.isPending}
									onClick={() => sendCode(true)}
								>
									{requestCode.isPending ? "Sending…" : "Turn on"}
								</Button>
							) : null}
						</div>
					</div>
					{enabled ? (
						<p className="text-muted-foreground text-xs">
							Codes go to {email}. This device is verified for this session.
						</p>
					) : null}

					{step.kind === "code" ? (
						<form
							className="space-y-3 border-t pt-4"
							onSubmit={e => {
								e.preventDefault()
								if (otp.length === 6) verifyAndApply(step.target)
							}}
						>
							<p className="text-sm">Enter the code we sent to {email}</p>
							<InputOTP
								maxLength={6}
								value={otp}
								onChange={value => {
									setOtp(value)
									setCodeError(null)
								}}
								aria-label="6-digit code"
								aria-invalid={codeError ? true : undefined}
								aria-describedby={codeError ? "security-mfa-code-error" : "security-mfa-code-help"}
								inputMode="numeric"
								pattern="[0-9]*"
							>
								<InputOTPGroup role="group" aria-label="6-digit code" className="gap-1.5">
									{Array.from({ length: 6 }).map((_, i) => (
										<InputOTPSlot
											key={i}
											index={i}
											className="border-muted-foreground/60 size-10 rounded-md border-l"
										/>
									))}
								</InputOTPGroup>
							</InputOTP>
							{codeError ? (
								<p
									id="security-mfa-code-error"
									aria-live="polite"
									className="text-xs text-red-700 dark:text-red-300"
								>
									{codeError}
								</p>
							) : null}
							<p id="security-mfa-code-help" className="text-muted-foreground text-xs">
								The code expires in {expiresMinutes ?? 5} minutes.
								{resendIn > 0
									? ` Didn't get it? You can send a new one in ${formatMmSs(resendIn)}.`
									: " Didn't get it?"}
							</p>
							<div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
								<Button
									type="button"
									variant="ghost"
									disabled={resendIn > 0 || requestCode.isPending}
									onClick={() => sendCode(step.target, true)}
								>
									Send a new code
								</Button>
								<Button type="button" variant="outline" onClick={cancel} disabled={pending}>
									Cancel
								</Button>
								<Button
									type="submit"
									variant={step.target ? "default" : "destructive"}
									disabled={otp.length !== 6 || pending}
								>
									{pending
										? "Checking…"
										: step.target
											? "Verify and turn on"
											: "Verify and turn off"}
								</Button>
							</div>
						</form>
					) : null}
				</div>
			)}

			<AlertDialog
				open={step.kind === "confirm-off"}
				onOpenChange={open => {
					if (!open && step.kind === "confirm-off") cancel()
				}}
			>
				<AlertDialogContent>
					<AlertDialogHeader>
						<AlertDialogTitle>Turn off two-step verification?</AlertDialogTitle>
						<AlertDialogDescription>
							Anyone with your password could sign in to the admin area. We&apos;ll email a code to
							confirm it&apos;s you.
						</AlertDialogDescription>
					</AlertDialogHeader>
					<AlertDialogFooter>
						<AlertDialogCancel>Keep it on</AlertDialogCancel>
						<Button
							type="button"
							variant="destructive"
							disabled={requestCode.isPending}
							onClick={() => sendCode(false)}
						>
							{requestCode.isPending ? "Sending…" : "Send code to turn off"}
						</Button>
					</AlertDialogFooter>
				</AlertDialogContent>
			</AlertDialog>
		</SecuritySection>
	)
}
