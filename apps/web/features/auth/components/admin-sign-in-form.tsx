"use client"

import * as React from "react"
import type { Route } from "next"
import Link from "next/link"
import { useForm } from "@tanstack/react-form"

import { Button } from "@/core/components/ui/button"
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/core/components/ui/card"
import { Field, FieldError, FieldGroup, FieldLabel } from "@/core/components/ui/field"
import { Input } from "@/core/components/ui/input"
import { Spinner } from "@/core/components/ui/spinner"
import { AuthBrandShell } from "@/features/auth/components/auth-brand-shell"
import { PasswordInput } from "@/features/auth/components/password-input"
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
		<AuthBrandShell desktopAlign="center">
			<div className="mx-auto w-full max-w-md space-y-5">
				<div className="space-y-2 text-center">
					<p className="text-primary border-primary/20 bg-primary/5 mx-auto inline-flex w-fit items-center gap-2 rounded-full border px-2.5 py-1 text-[11px] font-medium tracking-wide uppercase">
						<span className="bg-primary size-1.5 rounded-full" />
						Admin access
					</p>
					<h1 className="text-2xl font-semibold tracking-tight">Sign in to QLegal Admin</h1>
					<p className="text-muted-foreground text-sm">
						Use your administrator username to access the admin workspace.
					</p>
				</div>

				<Card className="rounded-lg">
					<CardHeader>
						<CardTitle>Administrator sign-in</CardTitle>
						<CardDescription>For admin and super admin accounts only.</CardDescription>
					</CardHeader>
					<CardContent>
						<form
							className="flex flex-col gap-3"
							onSubmit={e => {
								e.preventDefault()
								void form.handleSubmit()
							}}
						>
							<AdminSignInError error={loginMutation.error} isError={loginMutation.isError} />
							<FieldGroup className="gap-3">
								<form.Field
									name="username"
									children={field => {
										const isInvalid = field.state.meta.isTouched && !field.state.meta.isValid
										return (
											<Field data-invalid={isInvalid}>
												<FieldLabel htmlFor="admin-username">Username</FieldLabel>
												<Input
													id="admin-username"
													name={field.name}
													value={field.state.value}
													onBlur={field.handleBlur}
													onChange={e => field.handleChange(e.target.value)}
													aria-invalid={isInvalid}
													autoComplete="username"
													placeholder="admin"
													required
													disabled={isPending}
													className="h-9"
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
												<FieldLabel htmlFor="admin-password">Password</FieldLabel>
												<PasswordInput
													id="admin-password"
													name={field.name}
													value={field.state.value}
													onBlur={field.handleBlur}
													onChange={e => field.handleChange(e.target.value)}
													aria-invalid={isInvalid}
													autoComplete="current-password"
													required
													disabled={isPending}
													className="h-9"
												/>
												{isInvalid ? <FieldError errors={field.state.meta.errors} /> : null}
											</Field>
										)
									}}
								/>

								<Button type="submit" size="lg" className="w-full" disabled={isPending}>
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
					</CardContent>
				</Card>

				<p className="text-muted-foreground text-center text-sm">
					Need a regular account?{" "}
					<Link href={"/login" as Route} className="text-foreground font-medium hover:underline">
						Use email sign-in
					</Link>
				</p>
			</div>
		</AuthBrandShell>
	)
}
