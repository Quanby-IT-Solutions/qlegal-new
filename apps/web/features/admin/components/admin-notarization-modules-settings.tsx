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
	useAppointmentsModuleStatusQuery,
	useNotarizeModuleStatusQuery,
	useSetAppointmentsModuleMutation,
	useSetNotarizeModuleMutation,
} from "@/features/platform-modules/api/platform-modules.hooks"

export function AdminNotarizationModulesSettings() {
	const profileQ = useAuthProfileMeQuery()
	const notarizeQ = useNotarizeModuleStatusQuery()
	const appointmentsQ = useAppointmentsModuleStatusQuery()
	const setNotarize = useSetNotarizeModuleMutation()
	const setAppointments = useSetAppointmentsModuleMutation()
	const isSuperAdmin = profileQ.data?.role === "super_admin"

	if (profileQ.isPending) return null
	if (!isSuperAdmin) return null

	const notarizeEnabled = notarizeQ.data?.enabled ?? false
	const appointmentsEnabled = appointmentsQ.data?.enabled ?? false

	const applyNotarize = (nextEnabled: boolean) => {
		void setNotarize
			.mutateAsync({ enabled: nextEnabled })
			.then(() => {
				toast.success(nextEnabled ? "Notarize page enabled" : "Notarize page disabled")
			})
			.catch((err: unknown) => {
				const text = err instanceof Error ? err.message : "Could not update Notarize module"
				toast.error(text)
			})
	}

	const applyAppointments = (nextEnabled: boolean) => {
		void setAppointments
			.mutateAsync({ enabled: nextEnabled })
			.then(() => {
				toast.success(nextEnabled ? "Appointments page enabled" : "Appointments page disabled")
			})
			.catch((err: unknown) => {
				const text = err instanceof Error ? err.message : "Could not update Appointments module"
				toast.error(text)
			})
	}

	return (
		<Card>
			<CardHeader>
				<CardTitle>Notarization modules</CardTitle>
				<CardDescription>
					Turn client Notarize and ENP Appointments on or off. When off, users see a pause message
					that notarization resumes once ENPs are accredited by the Supreme Court. New bookings are
					blocked while Notarize is off.
				</CardDescription>
			</CardHeader>
			<CardContent className="space-y-3">
				<div className="flex items-center justify-between gap-4 rounded-md border p-3">
					<div className="space-y-0.5">
						<div className="flex items-center gap-2">
							<p className="text-sm font-semibold">Notarize (client)</p>
							<Badge variant={notarizeEnabled ? "default" : "secondary"}>
								{notarizeEnabled ? "ON" : "OFF"}
							</Badge>
						</div>
						<p className="text-muted-foreground text-xs">
							{notarizeEnabled
								? "Clients can open /book-appointments and start notarization."
								: "Client Notarize is paused until Supreme Court–accredited ENPs are available."}
						</p>
					</div>
					<Switch
						checked={notarizeEnabled}
						disabled={notarizeQ.isPending || setNotarize.isPending}
						onCheckedChange={applyNotarize}
						aria-label="Toggle Notarize module"
					/>
				</div>

				<div className="flex items-center justify-between gap-4 rounded-md border p-3">
					<div className="space-y-0.5">
						<div className="flex items-center gap-2">
							<p className="text-sm font-semibold">Appointments (ENP)</p>
							<Badge variant={appointmentsEnabled ? "default" : "secondary"}>
								{appointmentsEnabled ? "ON" : "OFF"}
							</Badge>
						</div>
						<p className="text-muted-foreground text-xs">
							{appointmentsEnabled
								? "ENPs can open /appointments and manage notarization work."
								: "ENP Appointments is paused until Supreme Court–accredited ENPs are available."}
						</p>
					</div>
					<Switch
						checked={appointmentsEnabled}
						disabled={appointmentsQ.isPending || setAppointments.isPending}
						onCheckedChange={applyAppointments}
						aria-label="Toggle Appointments module"
					/>
				</div>
			</CardContent>
		</Card>
	)
}
