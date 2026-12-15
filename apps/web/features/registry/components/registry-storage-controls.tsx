"use client"

import * as React from "react"
import type { Route } from "next"
import Link from "next/link"
import { toast } from "sonner"

import {
	AlertDialog,
	AlertDialogAction,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
} from "@/core/components/ui/alert-dialog"
import { Badge } from "@/core/components/ui/badge"
import { Button, buttonVariants } from "@/core/components/ui/button"
import { cn } from "@/core/lib/utils"

import { useUpgradeRegistryStorageMutation } from "../api/registry.hooks"
import type { RegistryAct } from "../lib/fixtures"
import { useRegistryReadOnly } from "../lib/registry-acting-enp-context"

export function RegistryStorageStatusBadge({
	act,
	className,
}: {
	act: Pick<RegistryAct, "storageStatus" | "storageDaysRemaining">
	className?: string
}) {
	if (act.storageStatus === "expiring") {
		const days = Math.max(act.storageDaysRemaining, 1)
		return (
			<Badge
				variant="outline"
				className={cn("border-amber-500/40 text-xs text-amber-700", className)}
			>
				Storage expires in {days} day{days === 1 ? "" : "s"}
			</Badge>
		)
	}
	if (act.storageStatus === "expired") {
		return (
			<Badge
				variant="outline"
				className={cn("border-destructive/40 text-destructive text-xs", className)}
			>
				Storage expired
			</Badge>
		)
	}
	return null
}

export function RegistryUpgradeStorageButton({
	actId,
	className,
}: {
	actId: string
	className?: string
}) {
	const upgrade = useUpgradeRegistryStorageMutation()
	const [confirmOpen, setConfirmOpen] = React.useState(false)
	const readOnly = useRegistryReadOnly()

	const onConfirmUpgrade = React.useCallback(async () => {
		try {
			await upgrade.mutateAsync(actId)
			setConfirmOpen(false)
			toast.success("Storage upgraded by 1 year")
		} catch (error) {
			const message =
				error instanceof Error && error.message.trim() ? error.message : "Could not upgrade storage"
			toast.error(message, {
				action: {
					label: "Buy tokens",
					onClick: () => {
						window.location.assign("/profile?focus=tokens")
					},
				},
			})
		}
	}, [actId, upgrade])

	// Secretaries view the book only; the ENP upgrades storage (it debits the ENP's tokens).
	if (readOnly) return null

	return (
		<div className={cn("flex flex-wrap items-center gap-2", className)}>
			<Button
				type="button"
				size="sm"
				variant="default"
				disabled={upgrade.isPending}
				onClick={() => setConfirmOpen(true)}
			>
				Upgrade Storage Period
			</Button>
			<span className="text-muted-foreground text-xs">1 token · 1 year</span>
			<Link
				href={"/profile?focus=tokens" as Route}
				className={cn(buttonVariants({ variant: "link", size: "sm" }), "h-auto px-0 text-xs")}
			>
				Buy tokens
			</Link>

			<AlertDialog
				open={confirmOpen}
				onOpenChange={open => {
					if (upgrade.isPending) return
					setConfirmOpen(open)
				}}
			>
				<AlertDialogContent size="sm">
					<AlertDialogHeader>
						<AlertDialogTitle>Upgrade storage period?</AlertDialogTitle>
						<AlertDialogDescription>
							This will debit <strong>1 token</strong> from your balance and extend access to this
							notarial-book document by <strong>1 year</strong>.
						</AlertDialogDescription>
					</AlertDialogHeader>
					<AlertDialogFooter>
						<AlertDialogCancel disabled={upgrade.isPending}>Cancel</AlertDialogCancel>
						<AlertDialogAction
							disabled={upgrade.isPending}
							onClick={e => {
								e.preventDefault()
								void onConfirmUpgrade()
							}}
						>
							{upgrade.isPending ? "Upgrading…" : "Confirm upgrade"}
						</AlertDialogAction>
					</AlertDialogFooter>
				</AlertDialogContent>
			</AlertDialog>
		</div>
	)
}
