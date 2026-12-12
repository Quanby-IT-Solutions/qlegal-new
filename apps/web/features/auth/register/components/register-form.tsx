"use client"

import * as React from "react"
import type { Route } from "next"
import Image from "next/image"
import Link from "next/link"
import { useSearchParams } from "next/navigation"
import { useForm } from "@tanstack/react-form"

import { Button, buttonVariants } from "@/core/components/ui/button"
import { Card, CardContent } from "@/core/components/ui/card"
import {
	Field,
	FieldDescription,
	FieldError,
	FieldGroup,
	FieldLabel,
	FieldSeparator,
} from "@/core/components/ui/field"
import { Input } from "@/core/components/ui/input"
import { sanitizePhoneInput } from "@/core/lib/phone-input"
import { cn } from "@/core/lib/utils"
import { PasswordInput } from "@/features/auth/components/password-input"
import { PasswordRequirements } from "@/features/auth/components/password-requirements"
import { SignupLegalConsent } from "@/features/auth/components/signup-legal-consent"
import { SocialLoginButtons } from "@/features/auth/components/social-login-buttons"
import { readPostLoginRedirectFromQuery } from "@/features/auth/lib/post-login-redirect"

import { RegisterMobileSchema } from "../api/register-mobile"
import { useRegisterMutation } from "../api/register.hooks"
import { RegisterSchema } from "../api/register.schema"

export function RegisterForm({ className, ...props }: React.ComponentProps<"div">) {
	const searchParams = useSearchParams()
	const redirectTo = readPostLoginRedirectFromQuery(searchParams)
	const {
		mutateAsync: register,
		isPending,
		isError,
		error,
	} = useRegisterMutation({ postAuthRedirectPath: redirectTo })
	const loginHref = (
		redirectTo ? `/login?redirect=${encodeURIComponent(redirectTo)}` : "/login"
	) as Route
	const [hasConsented, setHasConsented] = React.useState(false)

	const form = useForm({
		defaultValues: {
			firstName: "",
			middleName: "",
			lastName: "",
			suffix: "",
			email: "",
			mobileNumber: "",
			password: "",
		},
		validators: {
			onSubmit: RegisterSchema,
		},
		onSubmit: async ({ value }) => {
			await register(value)
		},
	})

	return (
		<div className={cn("flex flex-col gap-6", className)} {...props}>
			<Card className="overflow-hidden p-0">
				<CardContent className="grid p-0 md:grid-cols-2">
					<form
						className="p-6 md:p-8"
						onSubmit={e => {
							e.preventDefault()
							if (!hasConsented) return
							form.handleSubmit()
						}}
					>
						<FieldGroup>
							<div className="flex flex-col items-center gap-2 text-center">
								<h1 className="text-2xl font-bold">Create an account</h1>
								<p className="text-muted-foreground text-balance">Sign up to get started</p>
							</div>

							{isError && (
								<div className="bg-destructive/10 text-destructive dark:bg-destructive/20 rounded-lg p-3 text-sm">
									{error instanceof Error ? error.message : "An unexpected error occurred"}
								</div>
							)}

							<div className="grid gap-4 sm:grid-cols-2">
								<form.Field
									name="firstName"
									children={field => {
										const isInvalid = field.state.meta.isTouched && !field.state.meta.isValid
										return (
											<Field data-invalid={isInvalid}>
												<FieldLabel htmlFor={field.name}>First name</FieldLabel>
												<Input
													id={field.name}
													name={field.name}
													type="text"
													value={field.state.value || ""}
													onBlur={field.handleBlur}
													onChange={e => field.handleChange(e.target.value)}
													aria-invalid={isInvalid}
													placeholder="Juan"
													autoComplete="given-name"
													disabled={isPending}
												/>
												{isInvalid && <FieldError errors={field.state.meta.errors} />}
											</Field>
										)
									}}
								/>

								<form.Field
									name="lastName"
									children={field => {
										const isInvalid = field.state.meta.isTouched && !field.state.meta.isValid
										return (
											<Field data-invalid={isInvalid}>
												<FieldLabel htmlFor={field.name}>Last name</FieldLabel>
												<Input
													id={field.name}
													name={field.name}
													type="text"
													value={field.state.value || ""}
													onBlur={field.handleBlur}
													onChange={e => field.handleChange(e.target.value)}
													aria-invalid={isInvalid}
													placeholder="Dela Cruz"
													autoComplete="family-name"
													disabled={isPending}
												/>
												{isInvalid && <FieldError errors={field.state.meta.errors} />}
											</Field>
										)
									}}
								/>

								<form.Field
									name="middleName"
									children={field => {
										const isInvalid = field.state.meta.isTouched && !field.state.meta.isValid
										return (
											<Field data-invalid={isInvalid}>
												<FieldLabel htmlFor={field.name}>
													Middle name{" "}
													<span className="text-muted-foreground font-normal">(optional)</span>
												</FieldLabel>
												<Input
													id={field.name}
													name={field.name}
													type="text"
													value={field.state.value || ""}
													onBlur={field.handleBlur}
													onChange={e => field.handleChange(e.target.value)}
													aria-invalid={isInvalid}
													placeholder="Santos"
													autoComplete="additional-name"
													disabled={isPending}
												/>
												{isInvalid && <FieldError errors={field.state.meta.errors} />}
											</Field>
										)
									}}
								/>

								<form.Field
									name="suffix"
									children={field => {
										const isInvalid = field.state.meta.isTouched && !field.state.meta.isValid
										return (
											<Field data-invalid={isInvalid}>
												<FieldLabel htmlFor={field.name}>
													Suffix{" "}
													<span className="text-muted-foreground font-normal">(optional)</span>
												</FieldLabel>
												<Input
													id={field.name}
													name={field.name}
													type="text"
													value={field.state.value || ""}
													onBlur={field.handleBlur}
													onChange={e => field.handleChange(e.target.value)}
													aria-invalid={isInvalid}
													placeholder="Jr., III"
													autoComplete="honorific-suffix"
													disabled={isPending}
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
									const isInvalid = field.state.meta.isTouched && !field.state.meta.isValid
									return (
										<Field data-invalid={isInvalid}>
											<FieldLabel htmlFor={field.name}>Email</FieldLabel>
											<Input
												id={field.name}
												name={field.name}
												type="email"
												value={field.state.value}
												onBlur={field.handleBlur}
												onChange={e => field.handleChange(e.target.value)}
												aria-invalid={isInvalid}
												placeholder="m@example.com"
												autoComplete="email"
												required
												disabled={isPending}
											/>
											{isInvalid && <FieldError errors={field.state.meta.errors} />}
										</Field>
									)
								}}
							/>

							<form.Field
								name="mobileNumber"
								validators={{
									onBlur: RegisterMobileSchema,
									onSubmit: RegisterMobileSchema,
								}}
								children={field => {
									const isInvalid = field.state.meta.isTouched && !field.state.meta.isValid
									return (
										<Field data-invalid={isInvalid}>
											<FieldLabel htmlFor={field.name}>Mobile number</FieldLabel>
											<Input
												id={field.name}
												name={field.name}
												type="tel"
												inputMode="tel"
												value={field.state.value}
												onBlur={field.handleBlur}
												onChange={e => field.handleChange(sanitizePhoneInput(e.target.value))}
												aria-invalid={isInvalid}
												placeholder="09XXXXXXXXX or +639XXXXXXXXX"
												autoComplete="tel"
												maxLength={32}
												required
												disabled={isPending}
											/>
											{isInvalid && <FieldError errors={field.state.meta.errors} />}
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
											<FieldLabel htmlFor={field.name}>Password</FieldLabel>
											<PasswordInput
												id={field.name}
												name={field.name}
												value={field.state.value}
												onBlur={field.handleBlur}
												onChange={e => field.handleChange(e.target.value)}
												aria-invalid={isInvalid}
												aria-describedby="register-password-requirements"
												required
												autoComplete="new-password"
												disabled={isPending}
											/>
											<PasswordRequirements
												id="register-password-requirements"
												password={field.state.value}
												invalid={isInvalid}
											/>
										</Field>
									)
								}}
							/>

							<SignupLegalConsent
								idPrefix="register-form"
								consented={hasConsented}
								onConsentChange={setHasConsented}
								disabled={isPending}
								actionLabel="Create account"
							/>

							<Field>
								<Button
									type="submit"
									disabled={isPending || !hasConsented}
									className="w-full hover:cursor-pointer"
								>
									{isPending ? "Creating account..." : "Create account"}
								</Button>
							</Field>

							<FieldSeparator className="*:data-[slot=field-separator-content]:bg-card">
								Or continue with
							</FieldSeparator>

							<SocialLoginButtons action="signup" disabled={!hasConsented} />

							<FieldDescription className="text-center">
								Already have an account?{" "}
								<Link
									className={cn(
										buttonVariants({ variant: "link" }),
										"text-muted-foreground h-auto px-0"
									)}
									href={loginHref}
								>
									Sign in
								</Link>
							</FieldDescription>
						</FieldGroup>
					</form>
					<div className="bg-muted relative hidden md:block">
						<Image
							src="/placeholder.svg"
							alt="Image"
							fill
							className="absolute inset-0 h-full w-full object-cover dark:brightness-[0.2] dark:grayscale"
						/>
					</div>
				</CardContent>
			</Card>
		</div>
	)
}
