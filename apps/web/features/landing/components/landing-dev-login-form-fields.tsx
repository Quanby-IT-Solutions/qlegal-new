"use client"

import * as React from "react"
import { useForm } from "@tanstack/react-form"
import { z } from "zod"

import { Button } from "@/core/components/ui/button"
import { Field, FieldError, FieldGroup, FieldLabel } from "@/core/components/ui/field"
import { Input } from "@/core/components/ui/input"
import { Spinner } from "@/core/components/ui/spinner"
import { cn } from "@/core/lib/utils"
import { PasswordInput } from "@/features/auth/components/password-input"

const DevLoginSchema = z.object({
	username: z.string().min(1, "Username is required"),
	password: z.string().min(1, "Password is required"),
})

type DevLoginVariant = "admin" | "super-admin" | "secretary"

const VARIANT_CONFIG = {
	"admin": {
		defaultUsername: "admin",
		usernameId: "admin-username",
		passwordId: "admin-password",
		submitLabel: "Open ENA panel",
		buttonClassName:
			"bg-amber-600 text-white hover:bg-amber-600/90 dark:bg-amber-500 dark:hover:bg-amber-500/90",
	},
	"super-admin": {
		defaultUsername: "superadmin",
		usernameId: "superadmin-username",
		passwordId: "superadmin-password",
		submitLabel: "Open super admin panel",
		buttonClassName:
			"bg-indigo-600 text-white hover:bg-indigo-600/90 dark:bg-indigo-500 dark:hover:bg-indigo-500/90",
	},
	"secretary": {
		defaultUsername: "secretary",
		usernameId: "secretary-username",
		passwordId: "secretary-password",
		submitLabel: "Open secretary console",
		buttonClassName:
			"bg-emerald-600 text-white hover:bg-emerald-600/90 dark:bg-emerald-500 dark:hover:bg-emerald-500/90",
	},
} as const

export function LandingDevLoginFormFields({
	variant,
	onSubmit,
	isPending,
	isError,
	error,
}: {
	variant: DevLoginVariant
	onSubmit: (value: z.infer<typeof DevLoginSchema>) => Promise<void>
	isPending: boolean
	isError: boolean
	error: unknown
}) {
	const config = VARIANT_CONFIG[variant]
	const defaultValues: z.infer<typeof DevLoginSchema> = {
		username: config.defaultUsername,
		password: "",
	}

	const form = useForm({
		defaultValues,
		validators: {
			onSubmit: DevLoginSchema,
		},
		onSubmit: async ({ value }) => {
			await onSubmit(value)
		},
	})

	return (
		<form
			className="space-y-4 text-left"
			onSubmit={e => {
				e.preventDefault()
				void form.handleSubmit()
			}}
		>
			<FieldGroup className="gap-4">
				{isError ? (
					<div
						className="border-destructive/30 bg-destructive/8 text-destructive rounded-md border px-3 py-2.5 text-sm"
						role="alert"
					>
						{error instanceof Error ? error.message : "Sign-in failed. Please try again."}
					</div>
				) : null}

				<form.Field
					name="username"
					children={field => {
						const isInvalid = field.state.meta.isTouched && !field.state.meta.isValid
						return (
							<Field data-invalid={isInvalid}>
								<FieldLabel htmlFor={config.usernameId}>Username</FieldLabel>
								<Input
									id={config.usernameId}
									name={field.name}
									autoComplete="username"
									value={field.state.value}
									onBlur={field.handleBlur}
									onChange={e => field.handleChange(e.target.value)}
									aria-invalid={isInvalid}
									disabled={isPending}
									required
									className="h-10"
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
								<FieldLabel htmlFor={config.passwordId}>Password</FieldLabel>
								<PasswordInput
									id={config.passwordId}
									name={field.name}
									autoComplete="current-password"
									value={field.state.value}
									onBlur={field.handleBlur}
									onChange={e => field.handleChange(e.target.value)}
									aria-invalid={isInvalid}
									disabled={isPending}
									required
									className="h-10"
								/>
								{isInvalid ? <FieldError errors={field.state.meta.errors} /> : null}
							</Field>
						)
					}}
				/>

				<Button
					type="submit"
					className={cn("h-10 w-full", config.buttonClassName)}
					disabled={isPending}
				>
					{isPending ? (
						<>
							<Spinner />
							Authenticating…
						</>
					) : (
						config.submitLabel
					)}
				</Button>
			</FieldGroup>
		</form>
	)
}
