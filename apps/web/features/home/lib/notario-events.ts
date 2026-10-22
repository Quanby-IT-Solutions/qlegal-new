export type NotarioEvent = {
	id: string
	title: string
	category: string
	date: string
	dateLabel: string
	time: string | null
	location: string | null
	src: string
	alt: string
	width: number
	height: number
}

export const notarioEvents: NotarioEvent[] = []
