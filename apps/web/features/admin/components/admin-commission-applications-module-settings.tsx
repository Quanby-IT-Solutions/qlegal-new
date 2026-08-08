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
import {
	useCommissionApplicationsModuleStatusQuery,
	useSetCommissionApplicationsModuleMutation,
} from "@/features/platform-modules/api/platform-modules.hooks"
import { useAuthProfileMeQuery } from "@/features/dashboard/api/dashboard.hooks"

export function AdminCommissionApplicationsModuleSettings() {
	const profileQ = useAuthProfileMeQuery()
	const statusQ = useCommissionApplicationsModuleStatusQuery()
	const setModule = useSetCommissionApplicationsModuleMutation()
	const isSuperAdmin = profileQ.data?.role === "super_admin"

	if (profileQ.isPending) return null
	if (!isSuperAdmin) return null

	const enabled = statusQ.data?.enabled ?? false

	const apply = (nextEnabled: boolean) => {
		void setModule
			.mutateAsync({ enabled: nextEnabled })
			.then(() => {
				toast.success(
					nextEnabled
						? "Commission Applications module enabled"
						: "Commission Applications module disabled"
				)
			})
			.catch((err: unknown) => {
				const text =
					err instanceof Error ? err.message : "Could not update Commission Applications module"
				toast.error(text)
			})
	}

	return (
		<Card>
			<CardHeader>
				<div className="flex items-center justify-between gap-3">
					<CardTitle>Commission Applications module</CardTitle>
					<Badge variant={enabled ? "default" : "secondary"}>
						{enabled ? "ON" : "OFF"}
					</Badge>
				</div>
				<CardDescription>
					When disabled, ENPs are not required to apply for electronic notarial accreditation, and
					apply / admin queue / hearing flows are hidden. Commission expiry and Supreme Court status
					gates still apply.
				</CardDescription>
			</CardHeader>
			<CardContent>
				<div className="flex items-center justify-between gap-4 rounded-md border p-3">
					<div className="space-y-0.5">
						<p className="text-sm font-semibold">
							{enabled
								? "Commission Applications is ON"
								: "Commission Applications is OFF"}
						</p>
						<p className="text-muted-foreground text-xs">
							{enabled
								? "ENPs must complete accreditation before notarial acts (unless already commissioned)."
								: "Accreditation/application blocks are lifted until you enable this module."}
						</p>
					</div>
					<Switch
						checked={enabled}
						disabled={statusQ.isPending || setModule.isPending}
						onCheckedChange={apply}
						aria-label="Toggle Commission Applications module"
					/>
				</div>
			</CardContent>
		</Card>
	)
}
