"use client"

import * as React from "react"
import { toast } from "sonner"

import { POSTPAID_CREDIT_LIMIT_MAX_TOKENS, TOKEN_PHP_PER_TOKEN } from "@repo/contracts"

import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/core/components/ui/card"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import { Switch } from "@/core/components/ui/switch"
import { useAuthProfileMeQuery } from "@/features/dashboard/api/dashboard.hooks"
import {
	usePaymentsModuleStatusQuery,
	usePostpaidBillingModuleStatusQuery,
	usePostpaidDefaultCreditLimitQuery,
	usePostpaidStatementPaymentModuleStatusQuery,
	useSetPaymentsModuleMutation,
	useSetPostpaidBillingModuleMutation,
	useSetPostpaidDefaultCreditLimitMutation,
	useSetPostpaidStatementPaymentModuleMutation,
	useSetTokenPurchaseModuleMutation,
	useTokenPurchaseModuleStatusQuery,
} from "@/features/platform-modules/api/platform-modules.hooks"

export function AdminCommerceModulesSettings() {
	const profileQ = useAuthProfileMeQuery()
	const tokenQ = useTokenPurchaseModuleStatusQuery()
	const paymentsQ = usePaymentsModuleStatusQuery()
	const setToken = useSetTokenPurchaseModuleMutation()
	const setPayments = useSetPaymentsModuleMutation()
	const postpaidQ = usePostpaidBillingModuleStatusQuery()
	const setPostpaid = useSetPostpaidBillingModuleMutation()
	const statementPayQ = usePostpaidStatementPaymentModuleStatusQuery()
	const setStatementPay = useSetPostpaidStatementPaymentModuleMutation()
	const isSuperAdmin = profileQ.data?.role === "super_admin"

	if (profileQ.isPending) return null
	if (!isSuperAdmin) return null

	const tokenEnabled = tokenQ.data?.enabled ?? false
	const altpaynetEnabled = paymentsQ.data?.enabled ?? false
	const postpaidEnabled = postpaidQ.data?.enabled ?? false
	const statementPayEnabled = statementPayQ.data?.enabled ?? false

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

	const applyAltPayNet = (nextEnabled: boolean) => {
		void setPayments
			.mutateAsync({ enabled: nextEnabled })
			.then(() => {
				toast.success(nextEnabled ? "Altpaynet enabled" : "Altpaynet disabled")
			})
			.catch((err: unknown) => {
				toast.error(err instanceof Error ? err.message : "Could not update Altpaynet")
			})
	}

	const applyPostpaid = (nextEnabled: boolean) => {
		void setPostpaid
			.mutateAsync({ enabled: nextEnabled })
			.then(() => {
				toast.success(nextEnabled ? "Postpaid billing enabled" : "Postpaid billing disabled")
			})
			.catch((err: unknown) => {
				toast.error(err instanceof Error ? err.message : "Could not update postpaid billing")
			})
	}

	const applyStatementPay = (nextEnabled: boolean) => {
		void setStatementPay
			.mutateAsync({ enabled: nextEnabled })
			.then(() => {
				toast.success(
					nextEnabled
						? "Postpaid statement payment enabled"
						: "Postpaid statement payment disabled"
				)
			})
			.catch((err: unknown) => {
				toast.error(
					err instanceof Error ? err.message : "Could not update postpaid statement payment"
				)
			})
	}

	return (
		<Card>
			<CardHeader>
				<CardTitle>Token & payment modules</CardTitle>
				<CardDescription>
					Turn token buying and Altpaynet checkout on or off. External payment, billing, and waived
					fees stay available when Altpaynet is off.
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
							<p className="text-sm font-semibold">Altpaynet</p>
							<Badge variant={altpaynetEnabled ? "default" : "secondary"}>
								{altpaynetEnabled ? "ON" : "OFF"}
							</Badge>
						</div>
						<p className="text-muted-foreground text-xs">
							{altpaynetEnabled
								? "Quotes, session fees, and Qredit purchases can check out with AltPayNet."
								: "New AltPayNet checkouts are off. External payment, billing, and waived fees stay available."}
						</p>
					</div>
					<Switch
						checked={altpaynetEnabled}
						disabled={paymentsQ.isPending || setPayments.isPending}
						onCheckedChange={applyAltPayNet}
						aria-label="Toggle Altpaynet"
					/>
				</div>

				<div className="flex items-center justify-between gap-4 rounded-md border p-3">
					<div className="space-y-0.5">
						<div className="flex items-center gap-2">
							<p className="text-sm font-semibold">Postpaid Qredit billing</p>
							<Badge variant={postpaidEnabled ? "default" : "secondary"}>
								{postpaidEnabled ? "ON" : "OFF"}
							</Badge>
						</div>
						<p className="text-muted-foreground text-xs">
							{postpaidEnabled
								? "ENPs can spend past their balance; usage is invoiced on the 1st of each month."
								: "ENPs need Qredits in their balance before spending (prepaid)."}
						</p>
					</div>
					<Switch
						checked={postpaidEnabled}
						disabled={postpaidQ.isPending || setPostpaid.isPending}
						onCheckedChange={applyPostpaid}
						aria-label="Toggle postpaid Qredit billing"
					/>
				</div>

				<div className="flex items-center justify-between gap-4 rounded-md border p-3">
					<div className="space-y-0.5">
						<div className="flex items-center gap-2">
							<p className="text-sm font-semibold">Postpaid statement payment</p>
							<Badge variant={statementPayEnabled ? "default" : "secondary"}>
								{statementPayEnabled ? "ON" : "OFF"}
							</Badge>
						</div>
						<p className="text-muted-foreground text-xs">
							{statementPayEnabled
								? "ENPs can pay open monthly statements by bank transfer."
								: "ENPs can see usage and statements but cannot pay in-app; they settle via separately sent billing statements."}
						</p>
					</div>
					<Switch
						checked={statementPayEnabled}
						disabled={statementPayQ.isPending || setStatementPay.isPending}
						onCheckedChange={applyStatementPay}
						aria-label="Toggle postpaid statement payment"
					/>
				</div>

				<PostpaidDefaultLimitField />
			</CardContent>
		</Card>
	)
}

function PostpaidDefaultLimitField() {
	const limitQ = usePostpaidDefaultCreditLimitQuery()
	const setLimit = useSetPostpaidDefaultCreditLimitMutation()
	const saved = limitQ.data?.creditLimitTokens
	const [draft, setDraft] = React.useState("")

	React.useEffect(() => {
		if (saved !== undefined) setDraft(String(saved))
	}, [saved])

	const parsed = Number(draft)
	const valid =
		draft.trim() !== "" &&
		Number.isInteger(parsed) &&
		parsed >= 0 &&
		parsed <= POSTPAID_CREDIT_LIMIT_MAX_TOKENS
	const dirty = valid && parsed !== saved

	const save = () => {
		if (!dirty) return
		void setLimit
			.mutateAsync(parsed)
			.then(() => toast.success(`Default postpaid limit set to ${parsed} Qredits`))
			.catch((err: unknown) => {
				toast.error(err instanceof Error ? err.message : "Could not update the postpaid limit")
			})
	}

	return (
		<form
			className="flex flex-col gap-3 rounded-md border p-3 sm:flex-row sm:items-end sm:justify-between"
			onSubmit={e => {
				e.preventDefault()
				save()
			}}
		>
			<div className="space-y-1.5">
				<Label htmlFor="postpaid-default-limit" className="text-sm font-semibold">
					Default postpaid limit
				</Label>
				<p className="text-muted-foreground text-xs">
					Most Qredits an ENP may owe (this month&apos;s usage plus unpaid statements) before new
					sessions need a balance. 1 Qredit = ₱{TOKEN_PHP_PER_TOKEN}. Per-ENP overrides are set on
					Postpaid statements.
				</p>
			</div>
			<div className="flex shrink-0 items-center gap-2">
				<Input
					id="postpaid-default-limit"
					type="number"
					inputMode="numeric"
					min={0}
					max={POSTPAID_CREDIT_LIMIT_MAX_TOKENS}
					step={1}
					className="w-28 tabular-nums"
					value={draft}
					disabled={limitQ.isPending}
					onChange={e => setDraft(e.target.value)}
					aria-invalid={draft.trim() !== "" && !valid}
				/>
				<Button type="submit" size="sm" disabled={!dirty || setLimit.isPending}>
					{setLimit.isPending ? "Saving…" : "Save"}
				</Button>
			</div>
		</form>
	)
}
