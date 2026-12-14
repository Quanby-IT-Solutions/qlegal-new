"use client"

import * as React from "react"
import type { Route } from "next"
import Link from "next/link"
import { useForm } from "@tanstack/react-form"
import { z } from "zod"

import { normalizePhilippineMobile, PhilippinePhoneSchema } from "@repo/contracts"

import { Button } from "@/core/components/ui/button"
import { Field, FieldError, FieldGroup, FieldLabel } from "@/core/components/ui/field"
import { Input } from "@/core/components/ui/input"
import { sanitizePhoneInput } from "@/core/lib/phone-input"
import { cn } from "@/core/lib/utils"
import { authIntroDelay, useAuthIntro } from "@/features/auth/components/auth-intro"
import { PasswordInput } from "@/features/auth/components/password-input"
import { PasswordRequirements } from "@/features/auth/components/password-requirements"
import { SignupLegalConsent } from "@/features/auth/components/signup-legal-consent"
import { GoogleIcon } from "@/features/auth/components/social-icons"
import { saveOAuthSignupPhone } from "@/features/auth/lib/oauth-signup-phone"
import { useLoginMutation } from "@/features/auth/login/api/login.hooks"
import { LoginSchema } from "@/features/auth/login/api/login.schema"
import { useRegisterMutation } from "@/features/auth/register/api/register.hooks"
import { RegisterSchema } from "@/features/auth/register/api/register.schema"

/**
 * Login only checks email and password, but this form always holds the register
 * fields too. TanStack Form requires the submit schema's input to be that full
 * value, so the unused fields are accepted and ignored.
 */
const credentialsFormLoginSchema = LoginSchema.extend({
	firstName: z.string(),
	middleName: z.string(),
	lastName: z.string(),
	suffix: z.string(),
	phone: z.string(),
})

interface AuthEmailCredentialsFormProps {
	mode: "login" | "register"
	postAuthRedirectPath?: string | null
	/** Prefill from invite links such as `/register?email=…`. */
	initialEmail?: string | null
	className?: string
	googlePending?: boolean
	onGoogleSignIn?: () => void
}

function AuthFormError({ error, isError }: { error: unknown; isError: boolean }) {
	if (!isError) return null
	return (
		<div
			className="border-destructive/30 bg-destructive/8 rounded-md border px-3 py-2.5 text-left"
			role="alert"
		>
			<p className="text-destructive text-sm font-medium">
				{error instanceof Error ? error.message : "Something went wrong. Please try again."}
			</p>
		</div>
	)
}

export function AuthEmailCredentialsForm({
	mode,
	postAuthRedirectPath,
	initialEmail = null,
	className,
	googlePending = false,
	onGoogleSignIn,
}: AuthEmailCredentialsFormProps) {
	const isRegister = mode === "register"
	const intro = useAuthIntro()
	const inputClassName =
		"auth-input bg-background/80 h-10 dark:border-white/15 dark:bg-[#0a1a3d] dark:text-foreground dark:placeholder:text-white/35 dark:focus-visible:border-[#5b8dff]/50"
	const labelClassName = "dark:text-white/85"

	const loginMutation = useLoginMutation({ postAuthRedirectPath })
	const registerMutation = useRegisterMutation({ postAuthRedirectPath })
	const isPending = isRegister ? registerMutation.isPending : loginMutation.isPending
	const isError = isRegister ? registerMutation.isError : loginMutation.isError
	const error = isRegister ? registerMutation.error : loginMutation.error
	const [hasConsented, setHasConsented] = React.useState(false)
	const [googlePhoneError, setGooglePhoneError] = React.useState<string | null>(null)
	const [submitAttempted, setSubmitAttempted] = React.useState(false)
	const busy = isPending || googlePending

	const form = useForm({
		defaultValues: {
			firstName: "",
			middleName: "",
			lastName: "",
			suffix: "",
			phone: "",
			email: initialEmail?.trim() || "",
			password: "",
		},
		validators: {
			// Standard Schema so TanStack Form maps issues onto field meta.errors.
			onSubmit: isRegister ? RegisterSchema : credentialsFormLoginSchema,
		},
		onSubmit: async ({ value }) => {
			try {
				if (isRegister) {
					await registerMutation.mutateAsync({
						firstName: value.firstName,
						middleName: value.middleName,
						lastName: value.lastName,
						suffix: value.suffix,
						phone: value.phone,
						email: value.email,
						password: value.password,
					})
					return
				}
				await loginMutation.mutateAsync({ email: value.email, password: value.password })
			} catch {
				// Mutation error state is shown via AuthFormError; avoid uncaught promise noise.
			}
		},
	})

	const fieldInvalid = (meta: { isTouched: boolean; isValid: boolean }) =>
		(meta.isTouched || submitAttempted) && !meta.isValid

	const handleGoogleClick = () => {
		if (!onGoogleSignIn) return
		const phone = form.getFieldValue("phone")
		const parsed = PhilippinePhoneSchema.safeParse(phone)
		if (!parsed.success) {
			setGooglePhoneError(parsed.error.issues[0]?.message ?? "Contact number is required")
			return
		}
		const normalized = normalizePhilippineMobile(parsed.data)
		if (!normalized) {
			setGooglePhoneError("Contact number is required")
			return
		}
		setGooglePhoneError(null)
		saveOAuthSignupPhone(normalized)
		onGoogleSignIn()
	}

	return (
		<form
			className={cn("flex flex-col gap-2.5", className)}
			noValidate
			onSubmit={e => {
				e.preventDefault()
				if (isRegister && !hasConsented) return
				setSubmitAttempted(true)
				void form.handleSubmit()
			}}
		>
			<AuthFormError error={error} isError={isError} />
			<FieldGroup className="gap-2.5">
				{isRegister ? (
					<>
						<div
							className={intro ? "auth-intro-item" : undefined}
							style={intro ? authIntroDelay("0.48s") : undefined}
						>
							<SignupLegalConsent
								idPrefix="auth-register"
								consented={hasConsented}
								onConsentChange={setHasConsented}
								disabled={busy}
								actionLabel="Create account"
								variant="inline"
							/>
						</div>
						<form.Field
							name="phone"
							children={field => {
								const isInvalid = fieldInvalid(field.state.meta) || Boolean(googlePhoneError)
								return (
									<Field
										data-invalid={isInvalid}
										className={intro ? "auth-intro-item" : undefined}
										style={intro ? authIntroDelay("0.52s") : undefined}
									>
										<FieldLabel htmlFor="auth-phone" className={labelClassName}>
											Mobile number
										</FieldLabel>
										<Input
											id="auth-phone"
											name={field.name}
											type="tel"
											inputMode="tel"
											value={field.state.value}
											onBlur={field.handleBlur}
											onChange={e => {
												setGooglePhoneError(null)
												field.handleChange(sanitizePhoneInput(e.target.value))
											}}
											aria-invalid={isInvalid}
											autoComplete="tel"
											placeholder="09XXXXXXXXX or +639XXXXXXXXX"
											maxLength={32}
											required
											disabled={busy}
											className={inputClassName}
										/>
										{googlePhoneError ? (
											<FieldError>{googlePhoneError}</FieldError>
										) : (
											isInvalid && <FieldError errors={field.state.meta.errors} />
										)}
									</Field>
								)
							}}
						/>
						{onGoogleSignIn ? (
							<div
								className={intro ? "auth-intro-item" : undefined}
								style={intro ? authIntroDelay("0.56s") : undefined}
							>
								<Button
									type="button"
									variant="outline"
									data-testid="continue-with-google"
									className="border-border/80 bg-background hover:bg-muted/60 dark:border-white/12 h-10 w-full gap-2.5 text-sm font-medium shadow-sm dark:bg-[#0a1a3d] dark:text-white dark:hover:bg-[#12244f]"
									disabled={busy}
									onClick={handleGoogleClick}
								>
									<span className="size-4.5 shrink-0">
										<GoogleIcon />
									</span>
									{googlePending ? "Redirecting…" : "Continue with Google"}
								</Button>
							</div>
						) : null}
						<div
							className={
								intro ? "auth-intro-item flex items-center gap-3" : "flex items-center gap-3"
							}
							style={intro ? authIntroDelay("0.64s") : undefined}
						>
							<div className="via-border/80 to-border/40 bg-linear-to-r h-px flex-1 from-transparent" />
							<span className="text-muted-foreground text-[0.625rem] uppercase tracking-wide dark:text-white/45">
								or
							</span>
							<div className="via-border/80 to-border/40 bg-linear-to-l h-px flex-1 from-transparent" />
						</div>
					</>
				) : null}
				{isRegister ? (
					<>
						<div
							className={
								intro
									? "auth-intro-item grid gap-2.5 sm:grid-cols-2"
									: "grid gap-2.5 sm:grid-cols-2"
							}
							style={intro ? authIntroDelay("0.72s") : undefined}
						>
							<form.Field
								name="firstName"
								children={field => {
									const isInvalid = fieldInvalid(field.state.meta)
									return (
										<Field data-invalid={isInvalid}>
											<FieldLabel htmlFor="auth-first-name" className={labelClassName}>
												First name
											</FieldLabel>
											<Input
												id="auth-first-name"
												name={field.name}
												type="text"
												value={field.state.value}
												onBlur={field.handleBlur}
												onChange={e => field.handleChange(e.target.value)}
												aria-invalid={isInvalid}
												autoComplete="given-name"
												placeholder="Juan"
												required
												disabled={busy}
												className={inputClassName}
											/>
											{isInvalid && <FieldError errors={field.state.meta.errors} />}
										</Field>
									)
								}}
							/>
							<form.Field
								name="lastName"
								children={field => {
									const isInvalid = fieldInvalid(field.state.meta)
									return (
										<Field data-invalid={isInvalid}>
											<FieldLabel htmlFor="auth-last-name" className={labelClassName}>
												Last name
											</FieldLabel>
											<Input
												id="auth-last-name"
												name={field.name}
												type="text"
												value={field.state.value}
												onBlur={field.handleBlur}
												onChange={e => field.handleChange(e.target.value)}
												aria-invalid={isInvalid}
												autoComplete="family-name"
												placeholder="Dela Cruz"
												required
												disabled={busy}
												className={inputClassName}
											/>
											{isInvalid && <FieldError errors={field.state.meta.errors} />}
										</Field>
									)
								}}
							/>
							<form.Field
								name="middleName"
								children={field => {
									const isInvalid = fieldInvalid(field.state.meta)
									return (
										<Field data-invalid={isInvalid}>
											<FieldLabel htmlFor="auth-middle-name" className={labelClassName}>
												Middle name <span className="font-normal opacity-70">(optional)</span>
											</FieldLabel>
											<Input
												id="auth-middle-name"
												name={field.name}
												type="text"
												value={field.state.value}
												onBlur={field.handleBlur}
												onChange={e => field.handleChange(e.target.value)}
												aria-invalid={isInvalid}
												autoComplete="additional-name"
												placeholder="Santos"
												disabled={busy}
												className={inputClassName}
											/>
											{isInvalid && <FieldError errors={field.state.meta.errors} />}
										</Field>
									)
								}}
							/>
							<form.Field
								name="suffix"
								children={field => {
									const isInvalid = fieldInvalid(field.state.meta)
									return (
										<Field data-invalid={isInvalid}>
											<FieldLabel htmlFor="auth-suffix" className={labelClassName}>
												Suffix <span className="font-normal opacity-70">(optional)</span>
											</FieldLabel>
											<Input
												id="auth-suffix"
												name={field.name}
												type="text"
												value={field.state.value}
												onBlur={field.handleBlur}
												onChange={e => field.handleChange(e.target.value)}
												aria-invalid={isInvalid}
												autoComplete="honorific-suffix"
												placeholder="Jr., III"
												disabled={busy}
												className={inputClassName}
											/>
											{isInvalid && <FieldError errors={field.state.meta.errors} />}
										</Field>
									)
								}}
							/>
						</div>
						<form.Field
							name="email"
							children={field => {
								const isInvalid = fieldInvalid(field.state.meta)
								return (
									<Field
										data-invalid={isInvalid}
										className={intro ? "auth-intro-item" : undefined}
										style={intro ? authIntroDelay("0.78s") : undefined}
									>
										<FieldLabel htmlFor="auth-email" className={labelClassName}>
											Email
										</FieldLabel>
										<Input
											id="auth-email"
											name={field.name}
											type="email"
											value={field.state.value}
											onBlur={field.handleBlur}
											onChange={e => field.handleChange(e.target.value)}
											aria-invalid={isInvalid}
											autoComplete="email"
											placeholder="you@example.com"
											required
											disabled={busy}
											className={inputClassName}
										/>
										{isInvalid && <FieldError errors={field.state.meta.errors} />}
									</Field>
								)
							}}
						/>
					</>
				) : (
					<form.Field
						name="email"
						children={field => {
							const isInvalid = fieldInvalid(field.state.meta)
							return (
								<Field
									data-invalid={isInvalid}
									className={intro ? "auth-intro-item" : undefined}
									style={intro ? authIntroDelay("0.56s") : undefined}
								>
									<FieldLabel htmlFor="auth-email" className={labelClassName}>
										Email
									</FieldLabel>
									<Input
										id="auth-email"
										name={field.name}
										type="email"
										value={field.state.value}
										onBlur={field.handleBlur}
										onChange={e => field.handleChange(e.target.value)}
										aria-invalid={isInvalid}
										autoComplete="email"
										placeholder="you@example.com"
										required
										disabled={busy}
										className={inputClassName}
									/>
									{isInvalid && <FieldError errors={field.state.meta.errors} />}
								</Field>
							)
						}}
					/>
				)}

				<form.Field
					name="password"
					children={field => {
						const isInvalid = fieldInvalid(field.state.meta)
						return (
							<Field
								data-invalid={isInvalid}
								className={intro ? "auth-intro-item" : undefined}
								style={intro ? authIntroDelay("0.68s") : undefined}
							>
								<div className="flex items-center justify-between gap-2">
									<FieldLabel htmlFor="auth-password" className={labelClassName}>
										Password
									</FieldLabel>
									{isRegister ? null : (
										<Link
											href={"/forgot-password" as Route}
											className="text-primary text-xs font-medium hover:underline dark:text-violet-200"
										>
											Forgot password?
										</Link>
									)}
								</div>
								<PasswordInput
									id="auth-password"
									name={field.name}
									value={field.state.value}
									onBlur={field.handleBlur}
									onChange={e => field.handleChange(e.target.value)}
									aria-invalid={isInvalid}
									aria-describedby={isRegister ? "auth-password-requirements" : undefined}
									autoComplete={isRegister ? "new-password" : "current-password"}
									placeholder={isRegister ? "Create a strong password" : "••••••••"}
									required
									disabled={busy}
									className={inputClassName}
								/>
								{isRegister ? (
									<PasswordRequirements
										id="auth-password-requirements"
										password={field.state.value}
										invalid={isInvalid}
									/>
								) : (
									isInvalid && <FieldError errors={field.state.meta.errors} />
								)}
							</Field>
						)
					}}
				/>

				<Button
					type="submit"
					disabled={busy || (isRegister && !hasConsented)}
					className={intro ? "auth-intro-item h-10 w-full font-medium" : "h-10 w-full font-medium"}
					style={intro ? authIntroDelay("0.78s") : undefined}
				>
					{isPending
						? isRegister
							? "Creating account…"
							: "Signing in…"
						: isRegister
							? "Create account"
							: "Sign in with email"}
				</Button>
			</FieldGroup>
		</form>
	)
}
