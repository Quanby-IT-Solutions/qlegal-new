import { brand } from "@/core/brand/brand"

export const notarioEvents = [
	{
		id: "nrea-october-14",
		title: `Meet ${brand.shortName} at NREA`,
		category: "Meet the team",
		date: "2026-10-14",
		dateLabel: "October 14, 2026",
		time: "1:00 PM – 5:00 PM",
		location: "Bayview Park Hotel, Roxas Boulevard, Ermita, Manila",
		src: "/events/notarioph-nrea-october-14.jpg",
		alt: `Meet the ${brand.name} team at NREA on October 14, 2026, from 1:00 PM to 5:00 PM at Bayview Park Hotel, Roxas Boulevard, Ermita, Manila.`,
		width: 1600,
		height: 1600,
	},
	{
		id: "online-notarization-launch",
		title: "Online Notarization Launch",
		category: "Platform launch",
		date: "2026-10-19",
		dateLabel: "October 19, 2026",
		time: null,
		location: null,
		src: "/events/notarioph-october-19-launch.jpg",
		alt: `${brand.name} announces online notarization beginning October 19: The countdown begins.`,
		width: 1080,
		height: 1080,
	},
] as const
