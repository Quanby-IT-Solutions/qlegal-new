"use client"

import { toast } from "sonner"

import { Badge } from "@/core/components/ui/badge"
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/core/components/ui/card"
import { Switch } from "@/core/components/ui/switch"
import { useAuthProfileMeQuery } from "@/features/dashboard/api/dashboard.hooks"
import {
	useEmailMfaDefaultStatusQuery,
	useSetEmailMfaDefaultMutation,
} from "@/features/platform-modules/api/platform-modules.hooks"

export function AdminEmailMfaSettings() {
	const profileQ = useAuthProfileMeQuery()
	const isSuperAdmin = profileQ.data?.role === "super_admin"
	const statusQ = useEmailMfaDefaultStatusQuery(isSuperAdmin)
	const setDefault = useSetEmailMfaDefaultMutation()

	if (profileQ.isPending) return null
	if (!isSuperAdmin) return null

	const enabled = statusQ.data?.enabled ?? true

	const apply = (nextEnabled: boolean) => {
		void setDefault
			.mutateAsync({ enabled: nextEnabled })
			.then(() => {
				toast.success(
					nextEnabled ? "Login MFA turned on for all users" : "Login MFA turned off for all users"
				)
			})
			.catch((err: unknown) => {
				toast.error(err instanceof Error ? err.message : "Could not update login MFA")
			})
	}

	return (
		<Card>
			<CardHeader>
				<CardTitle>Login MFA (email OTP)</CardTitle>
				<CardDescription>
					Turn the email one-time code at login on or off for every user. This also sets the default
					for new sign-ups. To change a single user, use the MFA switch on the Users page.
				</CardDescription>
			</CardHeader>
			<CardContent>
				<div className="flex items-center justify-between gap-4 rounded-md border p-3">
					<div className="space-y-0.5">
						<div className="flex items-center gap-2">
							<p className="text-sm font-semibold">MFA for all users</p>
							<Badge variant={enabled ? "default" : "secondary"}>{enabled ? "ON" : "OFF"}</Badge>
						</div>
						<p className="text-muted-foreground text-xs">
							{enabled
								? "Users must enter an emailed code after signing in."
								: "Users sign in without an emailed code."}
						</p>
					</div>
					<Switch
						checked={enabled}
						disabled={statusQ.isPending || setDefault.isPending}
						onCheckedChange={apply}
						aria-label="Toggle login MFA for all users"
					/>
				</div>
			</CardContent>
		</Card>
	)
}
