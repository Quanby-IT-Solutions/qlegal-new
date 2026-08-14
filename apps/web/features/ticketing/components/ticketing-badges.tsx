import { Badge } from "@/core/components/ui/badge"
import { cn } from "@/core/lib/utils"
import {
	ticketingLabel,
	ticketingPriorityStyles,
	ticketingStatusStyles,
	type TicketingPriority,
	type TicketingStatus,
} from "@/features/ticketing/lib/ticketing"

export function TicketingStatusBadge({
	status,
	className,
}: {
	status: TicketingStatus
	className?: string
}) {
	return (
		<Badge variant="outline" className={cn("gap-1.5", ticketingStatusStyles[status], className)}>
			<span aria-hidden className="size-1.5 rounded-full bg-current" />
			{ticketingLabel(status)}
		</Badge>
	)
}

export function TicketingPriorityBadge({
	priority,
	className,
}: {
	priority: TicketingPriority
	className?: string
}) {
	return (
		<Badge variant="outline" className={cn(ticketingPriorityStyles[priority], className)}>
			{ticketingLabel(priority)}
		</Badge>
	)
}
