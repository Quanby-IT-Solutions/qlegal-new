"use client"

import * as React from "react"
import { CheckmarkCircle02Icon, SquareLock02Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import { getPasswordPolicyError } from "@repo/auth/password-policy"

import { brand } from "@/core/brand/brand"
import { Button } from "@/core/components/ui/button"
import { Label } from "@/core/components/ui/label"
import { PasswordInput } from "@/features/auth/components/password-input"
import { PasswordRequirements } from "@/features/auth/components/password-requirements"
import {
	ACCOUNT_SESSIONS_QUERY_KEY,
	useChangePasswordMutation,
	useLinkedAccountsQuery,
} from "@/features/settings/api/settings.hooks"

import { SecurityCardSkeleton, SecuritySection } from "./security-parts"

function isWrongCurrentPassword(error: unknown): boolean {
	const message = error instanceof Error ? error.message.toLowerCase() : ""
	return message.includes("invalid password") || message.includes("incorrect password")
}

/** T-008 design §4A.4 card 1. */
export function PasswordCard() {
	const linkedAccounts = useLinkedAccountsQuery()
	const changePassword = useChangePasswordMutation()
	const queryClient = useQueryClient()
	const currentRef = React.useRef<HTMLInputElement>(null)
	const [currentPassword, setCurrentPassword] = React.useState("")
	const [newPassword, setNewPassword] = React.useState("")
	const [confirmPassword, setConfirmPassword] = React.useState("")
	const [submitted, setSubmitted] = React.useState(false)
	const [wrongCurrent, setWrongCurrent] = React.useState(false)
	const [updated, setUpdated] = React.useState(false)

	const hasCredentialAccount =
		linkedAccounts.data?.some(
			account => account.providerId === "credential" || account.providerId === "email"
		) ?? false

	const policyError = newPassword ? getPasswordPolicyError(newPassword) : null
	const mismatch = submitted && confirmPassword !== newPassword

	const submit = (event: React.FormEvent) => {
		event.preventDefault()
		setSubmitted(true)
		setUpdated(false)
		if (!currentPassword || !newPassword || policyError || confirmPassword !== newPassword) return
		changePassword.mutate(
			{ currentPassword, newPassword },
			{
				onSuccess: async () => {
					setCurrentPassword("")
					setNewPassword("")
					setConfirmPassword("")
					setSubmitted(false)
					setWrongCurrent(false)
					setUpdated(true)
					await queryClient.invalidateQueries({ queryKey: ACCOUNT_SESSIONS_QUERY_KEY })
				},
				onError: error => {
					if (isWrongCurrentPassword(error)) {
						setWrongCurrent(true)
						currentRef.current?.focus()
						return
					}
					toast.error("Couldn't change your password", {
						description: "Check your connection and try again.",
					})
				},
			}
		)
	}

	return (
		<SecuritySection
			id="security-password"
			icon={SquareLock02Icon}
			title="Password"
			description="Use a strong password you don't use anywhere else."
		>
			{linkedAccounts.isPending ? (
				<SecurityCardSkeleton label="Loading your security settings" />
			) : !hasCredentialAccount ? (
				<div className="text-sm">
					<p className="font-medium">Your account signs in with Google.</p>
					<p className="text-muted-foreground">
						There&apos;s no {brand.shortName} password on this account, so there&apos;s nothing to
						change here. Ask a super admin if you need email sign-in added.
					</p>
				</div>
			) : (
				<form className="space-y-4" onSubmit={submit} noValidate>
					{updated ? (
						<div
							role="status"
							className="flex gap-2 rounded-lg border border-emerald-300 bg-emerald-50 p-3 text-sm text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200"
						>
							<HugeiconsIcon icon={CheckmarkCircle02Icon} strokeWidth={2} aria-hidden />
							<div>
								<p className="font-medium">Password updated.</p>
								<p>You stay signed in here. Other devices were signed out.</p>
							</div>
						</div>
					) : null}
					<div className="space-y-1.5">
						<Label htmlFor="security-current-password">Current password</Label>
						<PasswordInput
							ref={currentRef}
							id="security-current-password"
							autoComplete="current-password"
							value={currentPassword}
							aria-invalid={wrongCurrent || (submitted && !currentPassword) ? true : undefined}
							aria-describedby={wrongCurrent ? "security-current-password-error" : undefined}
							onChange={e => {
								setCurrentPassword(e.target.value)
								setWrongCurrent(false)
							}}
						/>
						{wrongCurrent ? (
							<p
								id="security-current-password-error"
								className="text-xs text-red-700 dark:text-red-300"
							>
								That&apos;s not your current password.
							</p>
						) : null}
					</div>
					<div className="grid gap-4 sm:grid-cols-2">
						<div className="space-y-1.5">
							<Label htmlFor="security-new-password">New password</Label>
							<PasswordInput
								id="security-new-password"
								autoComplete="new-password"
								value={newPassword}
								aria-invalid={submitted && Boolean(policyError) ? true : undefined}
								aria-describedby="security-new-password-requirements"
								onChange={e => setNewPassword(e.target.value)}
							/>
						</div>
						<div className="space-y-1.5">
							<Label htmlFor="security-confirm-password">Confirm new password</Label>
							<PasswordInput
								id="security-confirm-password"
								autoComplete="new-password"
								value={confirmPassword}
								aria-invalid={mismatch ? true : undefined}
								aria-describedby={mismatch ? "security-confirm-password-error" : undefined}
								onChange={e => setConfirmPassword(e.target.value)}
							/>
							{mismatch ? (
								<p
									id="security-confirm-password-error"
									className="text-xs text-red-700 dark:text-red-300"
								>
									Passwords don&apos;t match.
								</p>
							) : null}
						</div>
					</div>
					<PasswordRequirements
						id="security-new-password-requirements"
						password={newPassword}
						invalid={submitted && Boolean(policyError)}
					/>
					<div className="flex flex-col gap-3 border-t pt-4 sm:flex-row sm:items-center sm:justify-between">
						<p className="text-muted-foreground text-xs">
							Changing it signs you out everywhere else.
						</p>
						<Button type="submit" className="h-11 sm:h-9" disabled={changePassword.isPending}>
							{changePassword.isPending ? "Updating…" : "Update password"}
						</Button>
					</div>
				</form>
			)}
		</SecuritySection>
	)
}
