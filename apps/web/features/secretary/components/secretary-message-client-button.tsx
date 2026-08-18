"use client"

import { useRouter } from "next/navigation"
import { Message01FreeIcons } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { toast } from "sonner"

import { Button } from "@/core/components/ui/button"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { useOpenDmConversationMutation } from "@/features/messages/api/messages.hooks"

export function SecretaryMessageClientButton({ clientUserId }: { clientUserId: string }) {
	const router = useRouter()
	const openConversation = useOpenDmConversationMutation()

	async function handleOpen() {
		try {
			await openConversation.mutateAsync(clientUserId)
			router.push("/secretary/messages")
		} catch (error) {
			toast.error(getOrpcMutationErrorMessage(error, "Could not open conversation"))
		}
	}

	return (
		<Button
			type="button"
			variant="outline"
			size="sm"
			disabled={openConversation.isPending}
			onClick={() => void handleOpen()}
		>
			<HugeiconsIcon icon={Message01FreeIcons} className="size-3.5" strokeWidth={2} />
			Message
		</Button>
	)
}
