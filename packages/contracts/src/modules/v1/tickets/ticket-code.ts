import { TicketCategoryMetadata, type TicketCategory } from "./tickets.schema.js"

export function formatTicketCode(category: TicketCategory, id: number): string {
	return `${TicketCategoryMetadata[category].code}-${id}-TICKET`
}
