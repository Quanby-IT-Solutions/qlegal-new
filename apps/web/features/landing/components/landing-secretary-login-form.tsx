"use client"

import { useSecretaryLandingLoginMutation } from "@/features/landing/api/secretary-login.hooks"
import { LandingDevLoginFormFields } from "@/features/landing/components/landing-dev-login-form-fields"

export function LandingSecretaryLoginForm({ onSuccess }: { onSuccess?: () => void }) {
	const { mutateAsync: login, isPending, isError, error } = useSecretaryLandingLoginMutation()

	return (
		<LandingDevLoginFormFields
			variant="secretary"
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
