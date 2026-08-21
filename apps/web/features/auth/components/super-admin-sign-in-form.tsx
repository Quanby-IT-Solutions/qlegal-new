"use client"

import * as React from "react"
import type { Route } from "next"
import Link from "next/link"
import { useForm } from "@tanstack/react-form"

import { Button } from "@/core/components/ui/button"
import { Field, FieldError, FieldGroup, FieldLabel } from "@/core/components/ui/field"
import { Input } from "@/core/components/ui/input"
import { Spinner } from "@/core/components/ui/spinner"
import { AuthBrandShell } from "@/features/auth/components/auth-brand-shell"
import { PasswordInput } from "@/features/auth/components/password-input"
import { useAdminLoginMutation } from "@/features/auth/login/api/admin-login.hooks"
import { AdminLoginSchema } from "@/features/auth/login/api/admin-login.schema"

function SignInError({ error, isError }: { error: unknown; isError: boolean }) {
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

export function SuperAdminSignInForm() {
	const loginMutation = useAdminLoginMutation()
	const isPending = loginMutation.isPending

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

	return (
		<AuthBrandShell>
			<div className="space-y-1.5 text-left">
				<h1 className="text-2xl font-bold tracking-tight text-[#021a4a] sm:text-[1.7rem] dark:text-white">
					Operator Access
				</h1>
				<p className="text-sm text-[#2e2e2e]/70 dark:text-white/60">
					Authorized platform operators only.
				</p>
			</div>

			<form
				className="flex flex-col gap-3.5"
				onSubmit={e => {
					e.preventDefault()
					void form.handleSubmit()
				}}
			>
				<SignInError error={loginMutation.error} isError={loginMutation.isError} />
				<FieldGroup className="gap-3">
					<form.Field
						name="username"
						children={field => {
							const isInvalid = field.state.meta.isTouched && !field.state.meta.isValid
							return (
								<Field data-invalid={isInvalid}>
									<FieldLabel htmlFor="superadmin-username">Username</FieldLabel>
									<Input
										id="superadmin-username"
										name={field.name}
										value={field.state.value}
										onBlur={field.handleBlur}
										onChange={e => field.handleChange(e.target.value)}
										aria-invalid={isInvalid}
										autoComplete="username"
										placeholder="Username"
										required
										disabled={isPending}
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
										<FieldLabel htmlFor="superadmin-password">Password</FieldLabel>
										<Link
											href={"/forgot-password" as Route}
											className="text-primary text-xs font-medium hover:underline dark:text-violet-200"
										>
											Forgot password?
										</Link>
									</div>
									<PasswordInput
										id="superadmin-password"
										name={field.name}
										value={field.state.value}
										onBlur={field.handleBlur}
										onChange={e => field.handleChange(e.target.value)}
										aria-invalid={isInvalid}
										autoComplete="current-password"
										required
										disabled={isPending}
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
						disabled={isPending}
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

			<p className="text-center text-sm text-[#2e2e2e]/70 dark:text-white/60">
				Need a regular account?{" "}
				<Link
					href={"/login" as Route}
					className="font-medium text-[#0346b4] hover:underline dark:text-[#5b8dff]"
				>
					Use email sign-in
				</Link>
			</p>
		</AuthBrandShell>
	)
}
