export interface AppointmentTitleOverviewItem {
	key: string
	label: string
	value: number
	color: string
}

export function buildAppointmentTitleOverview(
	appointments: { title: string }[],
	colors: readonly string[],
	limit = 5
): { data: AppointmentTitleOverviewItem[]; total: number } {
	const counts = new Map<string, { label: string; value: number }>()

	for (const appointment of appointments) {
		const label = appointment.title.trim()
		if (!label) continue

		const key = label.toLowerCase()
		const current = counts.get(key)
		counts.set(key, {
			label: current?.label ?? label,
			value: (current?.value ?? 0) + 1,
		})
	}

	const data = [...counts.entries()]
		.map(([key, item]) => ({ key, label: item.label, value: item.value }))
		.sort((left, right) => right.value - left.value || left.label.localeCompare(right.label))
		.slice(0, limit)
		.map((item, index) => ({
			...item,
			color: colors[index] ?? colors[0] ?? "#8b5cf6",
		}))

	return {
		data,
		total: data.reduce((sum, item) => sum + item.value, 0),
	}
}
