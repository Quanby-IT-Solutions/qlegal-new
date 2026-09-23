import { SalesEventDetailContent } from "@/features/sales-events/components/sales-event-detail-content"

export default async function SalesEventDetailPage({
	params,
}: {
	params: Promise<{ id: string }>
}) {
	const { id } = await params

	return <SalesEventDetailContent eventId={id} />
}
