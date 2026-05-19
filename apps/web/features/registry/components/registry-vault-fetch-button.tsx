"use client"

import * as React from "react"

import { Button } from "@/core/components/ui/button"
import { Spinner } from "@/core/components/ui/spinner"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { toast } from "sonner"

import { useRegistryRefreshNotarizedPdfMutation } from "../api/registry.hooks"
import type { RegistryAct } from "../lib/fixtures"

interface RegistryVaultFetchButtonProps {
	act: RegistryAct
	onAfterSuccess?: () => void | Promise<void>
	label?: string
	size?: React.ComponentProps<typeof Button>["size"]
	variant?: React.ComponentProps<typeof Button>["variant"]
	className?: string
}

/** Calls backend `refreshNotarizedPdf` (DocOnChain vault GET) when the act has a linked project UUID. */
export function RegistryVaultFetchButton({
	act,
	onAfterSuccess,
	label = "Fetch notarized PDF",
	size = "sm",
	variant = "outline",
	className,
}: RegistryVaultFetchButtonProps) {
	const mutation = useRegistryRefreshNotarizedPdfMutation()

	if (!act.doconchainProjectUuid || act.dcVaultLink.trim()) {
		return null
	}

	async function handleFetch() {
		try {
			await mutation.mutateAsync(act.id)
			toast.success("Notarized PDF link saved.")
			await Promise.resolve(onAfterSuccess?.())
		} catch (e) {
			toast.error(getOrpcMutationErrorMessage(e, "Could not fetch from DocOnChain."))
		}
	}

	return (
		<Button
			type="button"
			size={size}
			variant={variant}
			className={className}
			disabled={mutation.isPending}
			onClick={() => void handleFetch()}
		>
			{mutation.isPending ? <Spinner className="mr-1 size-3" /> : null}
			{label}
		</Button>
	)
}
