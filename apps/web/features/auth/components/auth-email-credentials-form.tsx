"use client"

import * as React from "react"
import { useSearchParams } from "next/navigation"
import { useForm } from "@tanstack/react-form"

import { Button } from "@/core/components/ui/button"
import { Field, FieldError, FieldGroup, FieldLabel } from "@/core/components/ui/field"
import { Input } from "@/core/components/ui/input"
import { cn } from "@/core/lib/utils"
import { sanitizePhoneInput } from "@/core/lib/phone-input"
import { PasswordInput } from "@/features/auth/components/password-input"
import { useLoginMutation } from "@/features/auth/login/api/login.hooks"
import { LoginSchema } from "@/features/auth/login/api/login.schema"
import { useRegisterMutation } from "@/features/auth/register/api/register.hooks"
import { RegisterSchema } from "@/features/auth/register/api/register.schema"

interface AuthEmailCredentialsFormProps {
	mode: "login" | "register"
	postAuthRedirectPath?: string | null
	className?: string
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

function readPrefill(searchParams: URLSearchParams, key: "email" | "name"): string {
	const raw = searchParams.get(key)?.trim() ?? ""
	if (key === "email") return raw.slice(0, 255)
	return raw.slice(0, 120)
}

export function AuthEmailCredentialsForm({
	mode,
	postAuthRedirectPath,
	className,
}: AuthEmailCredentialsFormProps) {
	const isRegister = mode === "register"
	const searchParams = useSearchParams()
	const prefillEmail = readPrefill(searchParams, "email")
	const prefillName = readPrefill(searchParams, "name")
	const inputClassName =
		"auth-input bg-background/80 h-10 dark:border-white/15 dark:bg-[#3d2f55] dark:text-foreground dark:placeholder:text-white/35 dark:focus-visible:border-violet-400/50"
	const labelClassName = "dark:text-white/85"

	const loginMutation = useLoginMutation({ postAuthRedirectPath })
	const registerMutation = useRegisterMutation({ postAuthRedirectPath })
	const isPending = isRegister ? registerMutation.isPending : loginMutation.isPending
	const isError = isRegister ? registerMutation.isError : loginMutation.isError
	const error = isRegister ? registerMutation.error : loginMutation.error

	const form = useForm({
		defaultValues: {
			name: prefillName,
			email: prefillEmail,
			phone: "",
			password: "",
		},
		validators: {
			onSubmit: ({ value }) => {
				const result = (isRegister ? RegisterSchema : LoginSchema).safeParse(
					isRegister
						? value
						: { email: value.email, password: value.password }
				)
				if (!result.success) return result.error
			},
		},
		onSubmit: async ({ value }) => {
			if (isRegister) {
				await registerMutation.mutateAsync({
					name: value.name,
					email: value.email,
					phone: value.phone,
					password: value.password,
				})
				return
			}
			await loginMutation.mutateAsync({ email: value.email, password: value.password })
		},
	})

	React.useEffect(() => {
		if (prefillEmail) form.setFieldValue("email", prefillEmail)
		if (prefillName) form.setFieldValue("name", prefillName)
	}, [form, prefillEmail, prefillName])

	return (
		<form
			className={cn("flex flex-col gap-2.5", className)}
			onSubmit={e => {
				e.preventDefault()
				void form.handleSubmit()
			}}
		>
			<AuthFormError error={error} isError={isError} />
			<FieldGroup className="gap-2.5">
				{isRegister ? (
					<div className="grid gap-2.5 sm:grid-cols-2">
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
						<form.Field
							name="phone"
							children={field => {
								const isInvalid = field.state.meta.isTouched && !field.state.meta.isValid
								return (
									<Field data-invalid={isInvalid} className="sm:col-span-2">
										<FieldLabel htmlFor="auth-phone" className={labelClassName}>
											Contact number
										</FieldLabel>
										<Input
											id="auth-phone"
											name={field.name}
											type="tel"
											inputMode="tel"
											value={field.state.value}
											onBlur={field.handleBlur}
											onChange={e => field.handleChange(sanitizePhoneInput(e.target.value))}
											aria-invalid={isInvalid}
											autoComplete="tel"
											placeholder="09XXXXXXXXX or +639XXXXXXXXX"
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

				<Button type="submit" disabled={isPending} className="h-10 w-full font-medium">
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
