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
	usePaymentsModuleStatusQuery,
	useSetPaymentsModuleMutation,
	useSetTokenPurchaseModuleMutation,
	useTokenPurchaseModuleStatusQuery,
} from "@/features/platform-modules/api/platform-modules.hooks"

export function AdminCommerceModulesSettings() {
	const profileQ = useAuthProfileMeQuery()
	const tokenQ = useTokenPurchaseModuleStatusQuery()
	const paymentsQ = usePaymentsModuleStatusQuery()
	const setToken = useSetTokenPurchaseModuleMutation()
	const setPayments = useSetPaymentsModuleMutation()
	const isSuperAdmin = profileQ.data?.role === "super_admin"

	if (profileQ.isPending) return null
	if (!isSuperAdmin) return null

	const tokenEnabled = tokenQ.data?.enabled ?? false
	const paymentsEnabled = paymentsQ.data?.enabled ?? false

	const applyToken = (nextEnabled: boolean) => {
		void setToken
			.mutateAsync({ enabled: nextEnabled })
			.then(() => {
				toast.success(nextEnabled ? "Token buying enabled" : "Token buying disabled")
			})
			.catch((err: unknown) => {
				toast.error(err instanceof Error ? err.message : "Could not update token buying")
			})
	}

	const applyPayments = (nextEnabled: boolean) => {
		void setPayments
			.mutateAsync({ enabled: nextEnabled })
			.then(() => {
				toast.success(nextEnabled ? "Payments enabled" : "Payments disabled")
			})
			.catch((err: unknown) => {
				toast.error(err instanceof Error ? err.message : "Could not update payments")
			})
	}

	return (
		<Card>
			<CardHeader>
				<CardTitle>Token & payment modules</CardTitle>
				<CardDescription>
					Turn token buying and online session/booking payments on or off. When off, users see a
					Coming soon message.
				</CardDescription>
			</CardHeader>
			<CardContent className="space-y-3">
				<div className="flex items-center justify-between gap-4 rounded-md border p-3">
					<div className="space-y-0.5">
						<div className="flex items-center gap-2">
							<p className="text-sm font-semibold">Token buying</p>
							<Badge variant={tokenEnabled ? "default" : "secondary"}>
								{tokenEnabled ? "ON" : "OFF"}
							</Badge>
						</div>
						<p className="text-muted-foreground text-xs">
							{tokenEnabled
								? "ENPs can buy tokens from Profile."
								: "Buy Tokens shows Coming soon until you enable this."}
						</p>
					</div>
					<Switch
						checked={tokenEnabled}
						disabled={tokenQ.isPending || setToken.isPending}
						onCheckedChange={applyToken}
						aria-label="Toggle token buying"
					/>
				</div>

				<div className="flex items-center justify-between gap-4 rounded-md border p-3">
					<div className="space-y-0.5">
						<div className="flex items-center gap-2">
							<p className="text-sm font-semibold">Online payments</p>
							<Badge variant={paymentsEnabled ? "default" : "secondary"}>
								{paymentsEnabled ? "ON" : "OFF"}
							</Badge>
						</div>
						<p className="text-muted-foreground text-xs">
							{paymentsEnabled
								? "Clients can pay booking quotes and session fees online."
								: "Pay now / checkout shows Coming soon until you enable this."}
						</p>
					</div>
					<Switch
						checked={paymentsEnabled}
						disabled={paymentsQ.isPending || setPayments.isPending}
						onCheckedChange={applyPayments}
						aria-label="Toggle online payments"
					/>
				</div>
			</CardContent>
		</Card>
	)
}
