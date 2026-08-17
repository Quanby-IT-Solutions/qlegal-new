"use client"

import * as React from "react"
import type { Route } from "next"
import Link from "next/link"
import { useForm } from "@tanstack/react-form"

import { Button, buttonVariants } from "@/core/components/ui/button"
import { Field, FieldError, FieldGroup, FieldLabel } from "@/core/components/ui/field"
import { Input } from "@/core/components/ui/input"
import { cn } from "@/core/lib/utils"
import { AuthBrandShell } from "@/features/auth/components/auth-brand-shell"
import { useForgotPasswordMutation } from "@/features/auth/login/api/forgot-password.hooks"
import { ForgotPasswordSchema } from "@/features/auth/login/api/forgot-password.schema"

export function ForgotPasswordForm() {
	const mutation = useForgotPasswordMutation()
	const [submittedEmail, setSubmittedEmail] = React.useState<string | null>(null)

	const form = useForm({
		defaultValues: {
			email: "",
		},
		validators: {
			onSubmit: ForgotPasswordSchema,
		},
		onSubmit: async ({ value }) => {
			await mutation.mutateAsync(value)
			setSubmittedEmail(value.email)
		},
	})

	if (submittedEmail) {
		return (
			<AuthBrandShell>
				<div className="space-y-1.5 text-left">
					<p className="border-border/80 bg-muted/50 text-muted-foreground inline-flex w-fit items-center gap-2 rounded-full border px-3 py-1 text-[11px] font-medium tracking-wide uppercase dark:border-white/10 dark:bg-[#3d2f55] dark:text-white/75">
						Check your email
					</p>
					<h1 className="text-foreground text-2xl font-semibold tracking-tight dark:text-white">
						Reset link sent
					</h1>
					<p className="text-muted-foreground text-sm leading-relaxed dark:text-white/60">
						If an account exists for {submittedEmail}, we sent a password reset link. It works for
						email and Google sign-in accounts. Check spam if you do not see it within a few minutes.
					</p>
				</div>
				<Link
					href={"/login" as Route}
					className={cn(buttonVariants(), "h-10 w-full font-medium")}
				>
					Back to sign in
				</Link>
			</AuthBrandShell>
		)
	}

	return (
		<AuthBrandShell>
			<div className="space-y-1.5 text-left">
				<p className="border-border/80 bg-muted/50 text-muted-foreground inline-flex w-fit items-center gap-2 rounded-full border px-3 py-1 text-[11px] font-medium tracking-wide uppercase dark:border-white/10 dark:bg-[#3d2f55] dark:text-white/75">
					Account recovery
				</p>
				<h1 className="text-foreground text-2xl font-semibold tracking-tight dark:text-white">
					Forgot your password?
				</h1>
				<p className="text-muted-foreground text-sm leading-relaxed dark:text-white/60">
					Enter the email on your account. We will send a reset link whether you signed in with
					email or Google.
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
								: "Could not send a reset email. Please try again."}
						</p>
					</div>
				) : null}

				<FieldGroup className="gap-2.5">
					<form.Field
						name="email"
						children={field => {
							const isInvalid = field.state.meta.isTouched && !field.state.meta.isValid
							return (
								<Field data-invalid={isInvalid}>
									<FieldLabel htmlFor="forgot-password-email">Email</FieldLabel>
									<Input
										id="forgot-password-email"
										name={field.name}
										type="email"
										value={field.state.value}
										onBlur={field.handleBlur}
										onChange={e => field.handleChange(e.target.value)}
										aria-invalid={isInvalid}
										autoComplete="email"
										placeholder="you@example.com"
										required
										disabled={mutation.isPending}
										className="auth-input bg-background/80 h-10 dark:border-white/15 dark:bg-[#3d2f55] dark:text-foreground dark:placeholder:text-white/35 dark:focus-visible:border-violet-400/50"
									/>
									{isInvalid ? <FieldError errors={field.state.meta.errors} /> : null}
								</Field>
							)
						}}
					/>

					<Button type="submit" disabled={mutation.isPending} className="h-10 w-full font-medium">
						{mutation.isPending ? "Sending…" : "Send reset link"}
					</Button>
				</FieldGroup>
			</form>

			<p className="text-muted-foreground text-center text-sm dark:text-white/55">
				Remembered it?{" "}
				<Link
					href={"/login" as Route}
					className="text-primary font-medium hover:underline dark:text-violet-200"
				>
					Sign in
				</Link>
			</p>
		</AuthBrandShell>
	)
}
