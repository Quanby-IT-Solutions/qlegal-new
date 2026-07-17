"use client"

import { useSuperAdminLandingLoginMutation } from "@/features/landing/api/super-admin-login.hooks"
import { LandingDevLoginFormFields } from "@/features/landing/components/landing-dev-login-form-fields"

export function LandingSuperAdminLoginForm({ onSuccess }: { onSuccess?: () => void }) {
	const { mutateAsync: login, isPending, isError, error } = useSuperAdminLandingLoginMutation()

	return (
		<LandingDevLoginFormFields
			variant="super-admin"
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
