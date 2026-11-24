"use client"

import * as React from "react"
import type { Route } from "next"
import Link from "next/link"
import { useSearchParams } from "next/navigation"
import { useForm } from "@tanstack/react-form"

import { Button, buttonVariants } from "@/core/components/ui/button"
import { Field, FieldError, FieldGroup, FieldLabel } from "@/core/components/ui/field"
import { cn } from "@/core/lib/utils"
import { AuthBrandShell } from "@/features/auth/components/auth-brand-shell"
import { PasswordInput } from "@/features/auth/components/password-input"
import { PasswordRequirements } from "@/features/auth/components/password-requirements"
import { useResetPasswordMutation } from "@/features/auth/login/api/reset-password.hooks"
import { ResetPasswordSchema } from "@/features/auth/login/api/reset-password.schema"

const inputClassName =
	"auth-input bg-background/80 h-10 dark:border-white/15 dark:bg-[#3d2f55] dark:text-foreground dark:placeholder:text-white/35 dark:focus-visible:border-violet-400/50"

export function ResetPasswordForm() {
	const searchParams = useSearchParams()
	const token = searchParams.get("token")?.trim() || ""
	const tokenError = searchParams.get("error")?.trim().toUpperCase() === "INVALID_TOKEN"
	const mutation = useResetPasswordMutation()
	const [succeeded, setSucceeded] = React.useState(false)

	const form = useForm({
		defaultValues: {
			password: "",
			confirmPassword: "",
		},
		validators: {
			onSubmit: ResetPasswordSchema,
		},
		onSubmit: async ({ value }) => {
			await mutation.mutateAsync({ password: value.password, token })
			setSucceeded(true)
		},
	})

	if (!token || tokenError) {
		return (
			<AuthBrandShell>
				<div className="space-y-1.5 text-left">
					<p className="border-border/80 bg-muted/50 text-muted-foreground inline-flex w-fit items-center gap-2 rounded-full border px-3 py-1 text-[0.6875rem] font-medium tracking-wide uppercase dark:border-white/10 dark:bg-[#3d2f55] dark:text-white/75">
						Link expired
					</p>
					<h1 className="text-foreground text-2xl font-semibold tracking-tight dark:text-white">
						This reset link is not valid
					</h1>
					<p className="text-muted-foreground text-sm leading-relaxed dark:text-white/60">
						The password reset link is missing, expired, or already used. Request a new one to set a
						password for email or Google accounts.
					</p>
				</div>
				<Link
					href={"/forgot-password" as Route}
					className={cn(buttonVariants(), "h-10 w-full font-medium")}
				>
					Request a new link
				</Link>
			</AuthBrandShell>
		)
	}

	if (succeeded) {
		return (
			<AuthBrandShell>
				<div className="space-y-1.5 text-left">
					<p className="border-border/80 bg-muted/50 text-muted-foreground inline-flex w-fit items-center gap-2 rounded-full border px-3 py-1 text-[0.6875rem] font-medium tracking-wide uppercase dark:border-white/10 dark:bg-[#3d2f55] dark:text-white/75">
						Password updated
					</p>
					<h1 className="text-foreground text-2xl font-semibold tracking-tight dark:text-white">
						You can sign in now
					</h1>
					<p className="text-muted-foreground text-sm leading-relaxed dark:text-white/60">
						Your password was reset. Sign in with this email and the new password, or continue with
						Google if that is how you usually sign in.
					</p>
				</div>
				<Link href={"/login" as Route} className={cn(buttonVariants(), "h-10 w-full font-medium")}>
					Sign in
				</Link>
			</AuthBrandShell>
		)
	}

	return (
		<AuthBrandShell>
			<div className="space-y-1.5 text-left">
				<p className="border-border/80 bg-muted/50 text-muted-foreground inline-flex w-fit items-center gap-2 rounded-full border px-3 py-1 text-[0.6875rem] font-medium tracking-wide uppercase dark:border-white/10 dark:bg-[#3d2f55] dark:text-white/75">
					Set a new password
				</p>
				<h1 className="text-foreground text-2xl font-semibold tracking-tight dark:text-white">
					Choose a new password
				</h1>
				<p className="text-muted-foreground text-sm leading-relaxed dark:text-white/60">
					This also lets Google sign-in accounts use email and password next time.
				</p>
			</div>

			<form
				className="flex flex-col gap-2.5"
				onSubmit={e => {
					e.preventDefault()
					void form.handleSubmit()
				}}
			>
				{mutation.isError ? (
					<div
						className="border-destructive/30 bg-destructive/8 rounded-md border px-3 py-2.5 text-left"
						role="alert"
					>
						<p className="text-destructive text-sm font-medium">
							{mutation.error instanceof Error
								? mutation.error.message
								: "Could not reset your password. Please try again."}
						</p>
					</div>
				) : null}

				<FieldGroup className="gap-2.5">
					<form.Field
						name="password"
						children={field => {
							const isInvalid = field.state.meta.isTouched && !field.state.meta.isValid
							return (
								<Field data-invalid={isInvalid}>
									<FieldLabel htmlFor="reset-password">New password</FieldLabel>
									<PasswordInput
										id="reset-password"
										name={field.name}
										value={field.state.value}
										onBlur={field.handleBlur}
										onChange={e => field.handleChange(e.target.value)}
										aria-invalid={isInvalid}
										aria-describedby="reset-password-requirements"
										autoComplete="new-password"
										placeholder="Create a strong password"
										required
										disabled={mutation.isPending}
										className={inputClassName}
									/>
									<PasswordRequirements
										id="reset-password-requirements"
										password={field.state.value}
										invalid={isInvalid}
									/>
								</Field>
							)
						}}
					/>

					<form.Field
						name="confirmPassword"
						children={field => {
							const isInvalid = field.state.meta.isTouched && !field.state.meta.isValid
							return (
								<Field data-invalid={isInvalid}>
									<FieldLabel htmlFor="reset-password-confirm">Confirm password</FieldLabel>
									<PasswordInput
										id="reset-password-confirm"
										name={field.name}
										value={field.state.value}
										onBlur={field.handleBlur}
										onChange={e => field.handleChange(e.target.value)}
										aria-invalid={isInvalid}
										autoComplete="new-password"
										placeholder="Repeat password"
										required
										disabled={mutation.isPending}
										className={inputClassName}
									/>
									{isInvalid ? <FieldError errors={field.state.meta.errors} /> : null}
								</Field>
							)
						}}
					/>

					<Button type="submit" disabled={mutation.isPending} className="h-10 w-full font-medium">
						{mutation.isPending ? "Saving…" : "Reset password"}
					</Button>
				</FieldGroup>
			</form>
		</AuthBrandShell>
	)
}
