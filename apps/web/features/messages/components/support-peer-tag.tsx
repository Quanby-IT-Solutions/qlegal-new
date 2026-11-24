import { Badge } from "@/core/components/ui/badge"

export function SupportPeerTag({ tag }: { tag: string | null | undefined }) {
	if (!tag) return null
	return (
		<Badge
			variant="secondary"
			className="max-w-full wrap-break-word whitespace-normal px-1.5 py-0 text-[0.625rem]"
		>
			{tag}
		</Badge>
	)
}
