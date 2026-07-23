"use client"

import { useRouter } from "next/navigation"
import { Message01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { toast } from "sonner"

import { Button } from "@/core/components/ui/button"
import { useOpenDmConversationMutation } from "@/features/messages/api/messages.hooks"

export function SecretaryMessageClientButton({ clientUserId }: { clientUserId: string | null }) {
	const router = useRouter()
	const openConversation = useOpenDmConversationMutation()

	if (!clientUserId) return null

	return (
		<Button
			type="button"
			variant="outline"
			size="sm"
			disabled={openConversation.isPending}
			onClick={async () => {
				try {
					const conversation = await openConversation.mutateAsync(clientUserId)
					router.push(`/secretary/messages?conversation=${conversation.id}`)
				} catch (error) {
					toast.error(error instanceof Error ? error.message : "Could not open conversation")
				}
			}}
		>
			<HugeiconsIcon icon={Message01Icon} className="size-4" />
			Message
		</Button>
	)
}
