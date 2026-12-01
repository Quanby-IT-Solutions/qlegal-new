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
	useDailyLivenessModuleStatusQuery,
	useEnpApproveLimitStatusQuery,
	useNotarizeModuleStatusQuery,
	useQueuedSignerAdmissionStatusQuery,
	useSetAppointmentsModuleMutation,
	useSetDailyLivenessModuleMutation,
	useSetEnpApproveLimitMutation,
	useSetNotarizeModuleMutation,
	useSetQueuedSignerAdmissionMutation,
} from "@/features/platform-modules/api/platform-modules.hooks"

export function AdminNotarizationModulesSettings() {
	const profileQ = useAuthProfileMeQuery()
	const notarizeQ = useNotarizeModuleStatusQuery()
	const appointmentsQ = useAppointmentsModuleStatusQuery()
	const approveLimitQ = useEnpApproveLimitStatusQuery()
	const queuedAdmissionQ = useQueuedSignerAdmissionStatusQuery()
	const dailyLivenessQ = useDailyLivenessModuleStatusQuery()
	const setNotarize = useSetNotarizeModuleMutation()
	const setAppointments = useSetAppointmentsModuleMutation()
	const setApproveLimit = useSetEnpApproveLimitMutation()
	const setQueuedAdmission = useSetQueuedSignerAdmissionMutation()
	const setDailyLiveness = useSetDailyLivenessModuleMutation()
	const isSuperAdmin = profileQ.data?.role === "super_admin"

	if (profileQ.isPending) return null
	if (!isSuperAdmin) return null

	const notarizeEnabled = notarizeQ.data?.enabled ?? false
	const appointmentsEnabled = appointmentsQ.data?.enabled ?? false
	const approveLimitEnabled = approveLimitQ.data?.enabled ?? false
	const queuedAdmissionEnabled = queuedAdmissionQ.data?.enabled ?? false
	const dailyLivenessEnabled = dailyLivenessQ.data?.enabled ?? false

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

	const applyApproveLimit = (nextEnabled: boolean) => {
		void setApproveLimit
			.mutateAsync({ enabled: nextEnabled })
			.then(() => {
				toast.success(
					nextEnabled
						? "ENP approve limit enabled (max 3 at a time)"
						: "ENP approve limit disabled (unlimited)"
				)
			})
			.catch((err: unknown) => {
				const text = err instanceof Error ? err.message : "Could not update ENP approve limit"
				toast.error(text)
			})
	}

	const applyQueuedAdmission = (nextEnabled: boolean) => {
		void setQueuedAdmission
			.mutateAsync({ enabled: nextEnabled })
			.then(() => {
				toast.success(
					nextEnabled
						? "Queued one-at-a-time enabled on send-quote"
						: "Queued one-at-a-time disabled on send-quote"
				)
			})
			.catch((err: unknown) => {
				const text = err instanceof Error ? err.message : "Could not update queued signer admission"
				toast.error(text)
			})
	}

	const applyDailyLiveness = (nextEnabled: boolean) => {
		void setDailyLiveness
			.mutateAsync({ enabled: nextEnabled })
			.then(() => {
				toast.success(
					nextEnabled
						? "Daily liveness enabled for ENP and client accounts"
						: "Daily liveness disabled"
				)
			})
			.catch((err: unknown) => {
				const text = err instanceof Error ? err.message : "Could not update daily liveness"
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
								? "Clients can open /transactions and start notarization."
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

				<div className="flex items-center justify-between gap-4 rounded-md border p-3">
					<div className="space-y-0.5">
						<div className="flex items-center gap-2">
							<p className="text-sm font-semibold">ENP approve limit (3)</p>
							<Badge variant={approveLimitEnabled ? "default" : "secondary"}>
								{approveLimitEnabled ? "ON" : "OFF"}
							</Badge>
						</div>
						<p className="text-muted-foreground text-xs">
							{approveLimitEnabled
								? "ENPs may hold at most 3 open-pool approvals at a time. Finishing or releasing one frees a slot."
								: "No concurrent cap — ENPs can approve as many open uploads as they want."}
						</p>
					</div>
					<Switch
						checked={approveLimitEnabled}
						disabled={approveLimitQ.isPending || setApproveLimit.isPending}
						onCheckedChange={applyApproveLimit}
						aria-label="Toggle ENP approve limit of 3"
					/>
				</div>

				<div className="flex items-center justify-between gap-4 rounded-md border p-3">
					<div className="space-y-0.5">
						<div className="flex items-center gap-2">
							<p className="text-sm font-semibold">Queued one-at-a-time (quote meetings)</p>
							<Badge variant={queuedAdmissionEnabled ? "default" : "secondary"}>
								{queuedAdmissionEnabled ? "ON" : "OFF"}
							</Badge>
						</div>
						<p className="text-muted-foreground text-xs">
							{queuedAdmissionEnabled
								? "ENPs can choose queued one-at-a-time when sending a video meeting quote."
								: "Send-quote hides queued admission; meetings use shared room only."}
						</p>
					</div>
					<Switch
						checked={queuedAdmissionEnabled}
						disabled={queuedAdmissionQ.isPending || setQueuedAdmission.isPending}
						onCheckedChange={applyQueuedAdmission}
						aria-label="Toggle queued one-at-a-time on send-quote"
					/>
				</div>

				<div className="flex items-center justify-between gap-4 rounded-md border p-3">
					<div className="space-y-0.5">
						<div className="flex items-center gap-2">
							<p className="text-sm font-semibold">Daily liveness</p>
							<Badge variant={dailyLivenessEnabled ? "default" : "secondary"}>
								{dailyLivenessEnabled ? "ON" : "OFF"}
							</Badge>
						</div>
						<p className="text-muted-foreground text-xs">
							{dailyLivenessEnabled
								? "Verified ENP and client accounts must pass HyperVerge liveness once per Asia/Manila day before sessions."
								: "Daily liveness is off. Signup KYC stays on; guest/witness lobby join does not require session liveness."}
						</p>
					</div>
					<Switch
						checked={dailyLivenessEnabled}
						disabled={dailyLivenessQ.isPending || setDailyLiveness.isPending}
						onCheckedChange={applyDailyLiveness}
						aria-label="Toggle daily liveness for ENP and client accounts"
					/>
				</div>
			</CardContent>
		</Card>
	)
}
