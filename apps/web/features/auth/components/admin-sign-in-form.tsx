"use client"

import * as React from "react"
import type { Route } from "next"
import Link from "next/link"
import { useForm } from "@tanstack/react-form"

import { Button } from "@/core/components/ui/button"
import { Field, FieldError, FieldGroup, FieldLabel } from "@/core/components/ui/field"
import { Input } from "@/core/components/ui/input"
import { Spinner } from "@/core/components/ui/spinner"
import { getApiUrl } from "@/core/lib/utils"
import { authClient } from "@/services/better-auth/auth-client"
import { AuthBrandShell } from "@/features/auth/components/auth-brand-shell"
import { GooglePrivacyConsentDialog } from "@/features/auth/components/google-privacy-consent-dialog"
import { PasswordInput } from "@/features/auth/components/password-input"
import { GoogleIcon } from "@/features/auth/components/social-icons"
import { getOAuthCallbackUrl, getOAuthErrorUrl } from "@/features/auth/lib/oauth-urls"
import { savePostLoginRedirect } from "@/features/auth/lib/post-login-redirect"
import { prepareFreshOAuthSignIn } from "@/features/auth/lib/prepare-fresh-oauth-sign-in"
import { useAdminLoginMutation } from "@/features/auth/login/api/admin-login.hooks"
import { AdminLoginSchema } from "@/features/auth/login/api/admin-login.schema"

function AdminSignInError({ error, isError }: { error: unknown; isError: boolean }) {
	if (!isError) return null

	return (
		<div
			className="border-destructive/30 bg-destructive/8 rounded-md border px-3 py-2.5 text-left"
			role="alert"
		>
			<p className="text-destructive text-sm font-medium">
				{error instanceof Error ? error.message : "Invalid username or password."}
			</p>
		</div>
	)
}

export function AdminSignInForm() {
	const loginMutation = useAdminLoginMutation()
	const isPending = loginMutation.isPending
	const [googlePending, setGooglePending] = React.useState(false)
	const [googleError, setGoogleError] = React.useState<string | null>(null)
	const [googleConsented, setGoogleConsented] = React.useState(false)
	const [googleConsentDialogOpen, setGoogleConsentDialogOpen] = React.useState(false)

	const form = useForm({
		defaultValues: {
			username: "",
			password: "",
		},
		validators: {
			onSubmit: AdminLoginSchema,
		},
		onSubmit: async ({ value }) => {
			await loginMutation.mutateAsync(value)
		},
	})

	const busy = isPending || googlePending

	const startGoogleSignIn = React.useCallback(async () => {
		setGooglePending(true)
		setGoogleError(null)
		try {
			await prepareFreshOAuthSignIn()
			savePostLoginRedirect("/admin")
			try {
				sessionStorage.setItem("ql-terms-consented", "1")
			} catch {
				/* ignore */
			}
			const result = await authClient.signIn.social({
				provider: "google",
				callbackURL: getOAuthCallbackUrl(),
				errorCallbackURL: getOAuthErrorUrl(),
			})
			if (result?.error) {
				setGoogleError(result.error.message || "Google sign-in failed. Please try again.")
				setGooglePending(false)
			}
		} catch (error) {
			const message = error instanceof Error ? error.message : String(error)
			if (/fetch failed|ECONNREFUSED|Failed to fetch|NetworkError|network/i.test(message)) {
				setGoogleError(
					`Cannot reach the auth server (${getApiUrl()}). Make sure the backend is running.`
				)
			} else {
				setGoogleError(message || "Unexpected error starting Google sign-in.")
			}
			setGooglePending(false)
		}
	}, [])

	return (
		<AuthBrandShell>
			<div className="space-y-1.5 text-left">
				<h1 className="text-2xl font-bold tracking-tight text-[#021a4a] sm:text-[1.7rem] dark:text-white">
					Admin Access
				</h1>
				<p className="text-sm text-[#2e2e2e]/70 dark:text-white/60">
					Sign in with your admin username or work email.
				</p>
			</div>

			<form
				className="flex flex-col gap-3.5"
				onSubmit={e => {
					e.preventDefault()
					void form.handleSubmit()
				}}
			>
				<AdminSignInError error={loginMutation.error} isError={loginMutation.isError} />
				{googleError ? (
					<div
						className="border-destructive/30 bg-destructive/8 rounded-md border px-3 py-2.5 text-left"
						role="alert"
					>
						<p className="text-destructive text-sm font-medium">{googleError}</p>
					</div>
				) : null}
				<FieldGroup className="gap-3">
					<form.Field
						name="username"
						children={field => {
							const isInvalid = field.state.meta.isTouched && !field.state.meta.isValid
							return (
								<Field data-invalid={isInvalid}>
									<FieldLabel htmlFor="admin-username">Username or email</FieldLabel>
									<Input
										id="admin-username"
										name={field.name}
										value={field.state.value}
										onBlur={field.handleBlur}
										onChange={e => field.handleChange(e.target.value)}
										aria-invalid={isInvalid}
										autoComplete="username"
										placeholder="admin or you@firm.com"
										required
										disabled={busy}
										className="h-11"
									/>
									{isInvalid ? <FieldError errors={field.state.meta.errors} /> : null}
								</Field>
							)
						}}
					/>

					<form.Field
						name="password"
						children={field => {
							const isInvalid = field.state.meta.isTouched && !field.state.meta.isValid
							return (
								<Field data-invalid={isInvalid}>
									<div className="flex items-center justify-between gap-2">
										<FieldLabel htmlFor="admin-password">Password</FieldLabel>
										<Link
											href={"/forgot-password" as Route}
											className="text-primary text-xs font-medium hover:underline dark:text-violet-200"
										>
											Forgot password?
										</Link>
									</div>
									<PasswordInput
										id="admin-password"
										name={field.name}
										value={field.state.value}
										onBlur={field.handleBlur}
										onChange={e => field.handleChange(e.target.value)}
										aria-invalid={isInvalid}
										autoComplete="current-password"
										required
										disabled={busy}
										className="h-11"
									/>
									{isInvalid ? <FieldError errors={field.state.meta.errors} /> : null}
								</Field>
							)
						}}
					/>

					<Button
						type="submit"
						className="h-11 w-full bg-[#0346b4] font-medium text-white hover:bg-[#032d7a] dark:hover:bg-[#5b8dff]"
						disabled={busy}
					>
						{isPending ? (
							<>
								<Spinner />
								Signing in…
							</>
						) : (
							"Sign in"
						)}
					</Button>
				</FieldGroup>
			</form>

			<div className="flex items-center gap-3">
				<div className="via-border/80 to-border/40 h-px flex-1 bg-linear-to-r from-transparent" />
				<span className="text-muted-foreground text-[10px] tracking-wide uppercase dark:text-white/45">
					or
				</span>
				<div className="via-border/80 to-border/40 h-px flex-1 bg-linear-to-l from-transparent" />
			</div>

			<Button
				type="button"
				variant="outline"
				data-testid="admin-continue-with-google"
				className="border-border/80 bg-background hover:bg-muted/60 h-11 w-full gap-2.5 text-sm font-medium shadow-sm dark:border-white/12 dark:bg-[#3d2f55] dark:text-white dark:hover:bg-[#463560]"
				disabled={busy}
				onClick={() => setGoogleConsentDialogOpen(true)}
			>
				<span className="size-4.5 shrink-0">
					<GoogleIcon />
				</span>
				{googlePending ? "Redirecting…" : "Continue with Google"}
			</Button>

			<p className="text-center text-sm text-[#2e2e2e]/70 dark:text-white/60">
				Need a regular account?{" "}
				<Link
					href={"/login" as Route}
					className="font-medium text-[#0346b4] hover:underline dark:text-[#5b8dff]"
				>
					Use email sign-in
				</Link>
			</p>

			<GooglePrivacyConsentDialog
				open={googleConsentDialogOpen}
				onOpenChange={setGoogleConsentDialogOpen}
				consented={googleConsented}
				onConsentChange={setGoogleConsented}
				onConfirm={() => {
					setGoogleConsentDialogOpen(false)
					void startGoogleSignIn()
				}}
				isPending={googlePending}
				mode="login"
			/>
		</AuthBrandShell>
	)
}
