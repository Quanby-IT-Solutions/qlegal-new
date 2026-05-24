"use client"

import { useForm } from "@tanstack/react-form"
import { z } from "zod"

import { Button } from "@/core/components/ui/button"
import { Field, FieldError, FieldGroup, FieldLabel } from "@/core/components/ui/field"
import { Input } from "@/core/components/ui/input"
import { PasswordInput } from "@/features/auth/components/password-input"
import { useAdminLandingLoginMutation } from "@/features/landing/api/admin-login.hooks"

const AdminLoginSchema = z.object({
	username: z.string().min(1, "Username is required"),
	password: z.string().min(1, "Password is required"),
})

export function LandingAdminLoginForm({ onSuccess }: { onSuccess?: () => void }) {
	const { mutateAsync: login, isPending, isError, error } = useAdminLandingLoginMutation()

	const form = useForm({
		defaultValues: {
			username: "admin",
			password: "",
		},
		validators: {
			onSubmit: AdminLoginSchema,
		},
		onSubmit: async ({ value }) => {
			await login(value)
			onSuccess?.()
		},
	})

	return (
		<form
			className="text-left"
			onSubmit={e => {
				e.preventDefault()
				form.handleSubmit()
			}}
		>
			<FieldGroup>
				{isError && (
					<div className="bg-destructive/10 text-destructive rounded-lg p-3 text-sm">
						{error instanceof Error ? error.message : "Sign-in failed"}
					</div>
				)}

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
									autoComplete="username"
									value={field.state.value}
									onBlur={field.handleBlur}
									onChange={e => field.handleChange(e.target.value)}
									aria-invalid={isInvalid}
									disabled={isPending}
									required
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
								<FieldLabel htmlFor="admin-password">Password</FieldLabel>
								<PasswordInput
									id="admin-password"
									name={field.name}
									autoComplete="current-password"
									value={field.state.value}
									onBlur={field.handleBlur}
									onChange={e => field.handleChange(e.target.value)}
									aria-invalid={isInvalid}
									disabled={isPending}
									required
								/>
								{isInvalid && <FieldError errors={field.state.meta.errors} />}
							</Field>
						)
					}}
				/>

				<Button type="submit" className="w-full" disabled={isPending}>
					{isPending ? "Signing in…" : "Open admin panel"}
				</Button>
			</FieldGroup>
		</form>
	)
}
