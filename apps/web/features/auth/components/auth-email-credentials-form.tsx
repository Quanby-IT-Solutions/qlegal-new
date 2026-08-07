"use client"

import * as React from "react"
import { useForm } from "@tanstack/react-form"

import { Button } from "@/core/components/ui/button"
import { Field, FieldError, FieldGroup, FieldLabel } from "@/core/components/ui/field"
import { Input } from "@/core/components/ui/input"
import { cn } from "@/core/lib/utils"
import { PasswordInput } from "@/features/auth/components/password-input"
import { TermsPrivacyNote } from "@/features/auth/components/terms-privacy-note"
import { useLoginMutation } from "@/features/auth/login/api/login.hooks"
import { LoginSchema } from "@/features/auth/login/api/login.schema"
import { useRegisterMutation } from "@/features/auth/register/api/register.hooks"
import { RegisterSchema } from "@/features/auth/register/api/register.schema"

interface AuthEmailCredentialsFormProps {
	mode: "login" | "register"
	postAuthRedirectPath?: string | null
	className?: string
	consented?: boolean
	onConsented?: () => void
	onConsentChange?: (next: boolean) => void
	termsUrl?: string | null
	privacyUrl?: string | null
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
	className,
	consented,
	onConsented,
	onConsentChange,
	termsUrl,
	privacyUrl,
}: AuthEmailCredentialsFormProps) {
	const isRegister = mode === "register"
	const inputClassName =
		"auth-input bg-background/80 h-10 dark:border-white/15 dark:bg-[#3d2f55] dark:text-foreground dark:placeholder:text-white/35 dark:focus-visible:border-violet-400/50"
	const labelClassName = "dark:text-white/85"
	const isConsentControlled =
		typeof consented === "boolean" &&
		(typeof onConsentChange === "function" || typeof onConsented === "function")
	const [localHasConsented, setLocalHasConsented] = React.useState(false)
	const hasConsented = isConsentControlled ? consented : localHasConsented

	React.useEffect(() => {
		if (!isRegister) setLocalHasConsented(false)
	}, [isRegister])

	const loginMutation = useLoginMutation({ postAuthRedirectPath })
	const registerMutation = useRegisterMutation({ postAuthRedirectPath })
	const isPending = isRegister ? registerMutation.isPending : loginMutation.isPending
	const isError = isRegister ? registerMutation.isError : loginMutation.isError
	const error = isRegister ? registerMutation.error : loginMutation.error

	const form = useForm({
		defaultValues: { name: "", email: "", password: "" },
		validators: {
			onSubmit: ({ value }) => {
				const result = (isRegister ? RegisterSchema : LoginSchema).safeParse(
					isRegister ? value : { email: value.email, password: value.password }
				)
				if (!result.success) return result.error
			},
		},
		onSubmit: async ({ value }) => {
			if (isRegister) {
				await registerMutation.mutateAsync({
					name: value.name,
					email: value.email,
					password: value.password,
				})
				return
			}
			await loginMutation.mutateAsync({ email: value.email, password: value.password })
		},
	})

	return (
		<form
			className={cn("flex flex-col", isRegister ? "gap-3" : "gap-3", className)}
			onSubmit={e => {
				e.preventDefault()
				if (isRegister && !hasConsented) return
				void form.handleSubmit()
			}}
		>
			<AuthFormError error={error} isError={isError} />
			<FieldGroup className="gap-3">
				{isRegister ? (
					<div className="grid gap-3 sm:grid-cols-2">
						<form.Field
							name="name"
							children={field => {
								const isInvalid = field.state.meta.isTouched && !field.state.meta.isValid
								return (
									<Field data-invalid={isInvalid}>
										<FieldLabel htmlFor="auth-name" className={labelClassName}>
											Full name
										</FieldLabel>
										<Input
											id="auth-name"
											name={field.name}
											type="text"
											value={field.state.value}
											onBlur={field.handleBlur}
											onChange={e => field.handleChange(e.target.value)}
											aria-invalid={isInvalid}
											autoComplete="name"
											placeholder="Juan Dela Cruz"
											required
											disabled={isPending}
											className={inputClassName}
										/>
										{isInvalid && <FieldError errors={field.state.meta.errors} />}
									</Field>
								)
							}}
						/>
						<form.Field
							name="email"
							children={field => {
								const isInvalid = field.state.meta.isTouched && !field.state.meta.isValid
								return (
									<Field data-invalid={isInvalid}>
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
											disabled={isPending}
											className={inputClassName}
										/>
										{isInvalid && <FieldError errors={field.state.meta.errors} />}
									</Field>
								)
							}}
						/>
					</div>
				) : (
					<form.Field
						name="email"
						children={field => {
							const isInvalid = field.state.meta.isTouched && !field.state.meta.isValid
							return (
								<Field data-invalid={isInvalid}>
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
										disabled={isPending}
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
						const isInvalid = field.state.meta.isTouched && !field.state.meta.isValid
						return (
							<Field data-invalid={isInvalid}>
								<FieldLabel htmlFor="auth-password" className={labelClassName}>
									Password
								</FieldLabel>
								<PasswordInput
									id="auth-password"
									name={field.name}
									value={field.state.value}
									onBlur={field.handleBlur}
									onChange={e => field.handleChange(e.target.value)}
									aria-invalid={isInvalid}
									autoComplete={isRegister ? "new-password" : "current-password"}
									placeholder={isRegister ? "Min. 8 characters" : "••••••••"}
									required
									disabled={isPending}
									className={inputClassName}
								/>
								{isInvalid && <FieldError errors={field.state.meta.errors} />}
							</Field>
						)
					}}
				/>

				{isRegister ? (
					<div className="pt-1">
						<TermsPrivacyNote
							compact
							consentRequired
							consented={hasConsented}
							onConsentChange={
								isConsentControlled
									? onConsentChange
									: next => {
											setLocalHasConsented(next)
										}
							}
							onConsented={
								isConsentControlled
									? onConsented
									: () => {
											setLocalHasConsented(true)
										}
							}
							termsUrl={termsUrl}
							privacyUrl={privacyUrl}
						/>
					</div>
				) : null}

				<Button
					type="submit"
					disabled={isPending || (isRegister && !hasConsented)}
					className={cn("h-11 w-full font-medium", isRegister && "mt-1")}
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
