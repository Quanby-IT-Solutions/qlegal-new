"use client"

import { useAdminLandingLoginMutation } from "@/features/landing/api/admin-login.hooks"
import { LandingDevLoginFormFields } from "@/features/landing/components/landing-dev-login-form-fields"

export function LandingAdminLoginForm({ onSuccess }: { onSuccess?: () => void }) {
	const { mutateAsync: login, isPending, isError, error } = useAdminLandingLoginMutation()

	return (
		<LandingDevLoginFormFields
			variant="admin"
			onSubmit={async value => {
				await login(value)
				onSuccess?.()
			}}
			isPending={isPending}
			isError={isError}
			error={error}
		/>
	)
}
