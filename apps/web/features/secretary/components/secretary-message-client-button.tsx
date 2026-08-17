"use client"

import { useRouter } from "next/navigation"
import { Message01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { toast } from "sonner"

import { Button } from "@/core/components/ui/button"
import { useOpenDmConversationMutation } from "@/features/messages/api/messages.hooks"

type MessageSource = {
	label: string
	title: string
	fileObjectId?: string | null
	fileName?: string | null
}

export function SecretaryMessageClientButton({
	clientUserId,
	source,
}: {
	clientUserId: string | null
	source?: MessageSource
}) {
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
					const params = new URLSearchParams({ conversation: conversation.id })
					if (source) {
						params.set("context_label", source.label)
						params.set("context_title", source.title)
						if (source.fileObjectId?.trim()) {
							params.set("context_file_id", source.fileObjectId.trim())
						}
						if (source.fileName?.trim()) {
							params.set("context_file_name", source.fileName.trim())
						}
					}
					router.push(`/secretary/messages?${params.toString()}`)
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
