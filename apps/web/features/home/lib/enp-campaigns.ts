/** Campaign artwork and QR destinations supplied by NotarioPH.
 * Campaign IDs were verified against both live public directories on 2026-11-19.
 */
export type CampaignService = "notarization" | "consultation"

export interface EnpCampaign {
	src: string
	name: string
	href: string
	width: number
	height: number
	services: readonly CampaignService[]
	notarizationHref: string
	consultationHref: string
}

export const enpCampaigns: readonly EnpCampaign[] = [
	{
		src: "/enp-campaigns/enp-campaign-1.webp",
		name: "Atty. Talip",
		href: "https://notario.ph/login?redirect=%2Fconsultation%3Fchat%3DGutbCtj3ECxZTjOriZO4EEMQ8Zby6mBx",
		services: ["notarization", "consultation"],
		notarizationHref:
			"https://notario.ph/login?redirect=%2Fconsultation%3Fchat%3DGutbCtj3ECxZTjOriZO4EEMQ8Zby6mBx%26purpose%3Dnotarization",
		consultationHref:
			"https://notario.ph/login?redirect=%2Fconsultation%3Fchat%3DGutbCtj3ECxZTjOriZO4EEMQ8Zby6mBx",
		width: 1664,
		height: 1664,
	},
	{
		src: "/enp-campaigns/enp-campaign-2.webp",
		name: "Atty. Parreñas",
		href: "https://notario.ph/login?redirect=%2Fconsultation%3Fchat%3DTTJeYwNp3Dx45hGyDdjH3jI1qbqoS6AE",
		services: ["notarization", "consultation"],
		notarizationHref:
			"https://notario.ph/login?redirect=%2Fconsultation%3Fchat%3DTTJeYwNp3Dx45hGyDdjH3jI1qbqoS6AE%26purpose%3Dnotarization",
		consultationHref:
			"https://notario.ph/login?redirect=%2Fconsultation%3Fchat%3DTTJeYwNp3Dx45hGyDdjH3jI1qbqoS6AE",
		width: 1664,
		height: 1664,
	},
	{
		src: "/enp-campaigns/enp-campaign-3.webp",
		name: "Atty. Paulino",
		href: "https://notario.ph/login?redirect=%2Fconsultation%3Fchat%3DOupBVpvFxVzvaoektP4jzz9duaIFRAxj",
		services: ["notarization", "consultation"],
		notarizationHref:
			"https://notario.ph/login?redirect=%2Fconsultation%3Fchat%3DOupBVpvFxVzvaoektP4jzz9duaIFRAxj%26purpose%3Dnotarization",
		consultationHref:
			"https://notario.ph/login?redirect=%2Fconsultation%3Fchat%3DOupBVpvFxVzvaoektP4jzz9duaIFRAxj",
		width: 1664,
		height: 1664,
	},
	{
		src: "/enp-campaigns/enp-campaign-4.webp",
		name: "Atty. Malik",
		href: "https://notario.ph/login?redirect=%2Fconsultation%3Fchat%3DlwOyXeWLtRZ2njBpMFYp7B0jnd4b8H53",
		services: ["notarization", "consultation"],
		notarizationHref:
			"https://notario.ph/login?redirect=%2Fconsultation%3Fchat%3DlwOyXeWLtRZ2njBpMFYp7B0jnd4b8H53%26purpose%3Dnotarization",
		consultationHref:
			"https://notario.ph/login?redirect=%2Fconsultation%3Fchat%3DlwOyXeWLtRZ2njBpMFYp7B0jnd4b8H53",
		width: 1664,
		height: 1664,
	},
	{
		src: "/enp-campaigns/enp-campaign-5.webp",
		name: "Atty. Balunday",
		href: "https://notario.ph/login?redirect=%2Fconsultation%3Fchat%3DsNE094TyEoInpVLYHK5KpSeRknGsVB9q",
		services: ["notarization", "consultation"],
		notarizationHref:
			"https://notario.ph/login?redirect=%2Fconsultation%3Fchat%3DsNE094TyEoInpVLYHK5KpSeRknGsVB9q%26purpose%3Dnotarization",
		consultationHref:
			"https://notario.ph/login?redirect=%2Fconsultation%3Fchat%3DsNE094TyEoInpVLYHK5KpSeRknGsVB9q",
		width: 1664,
		height: 1664,
	},
	{
		src: "/enp-campaigns/enp-campaign-6.webp",
		name: "Atty. Bautista",
		href: "https://notario.ph/login?redirect=%2Fconsultation%3Fchat%3Dp0nYfcn4J5oZsff1kReIiff2apt48CKN",
		services: ["notarization", "consultation"],
		notarizationHref:
			"https://notario.ph/login?redirect=%2Fconsultation%3Fchat%3Dp0nYfcn4J5oZsff1kReIiff2apt48CKN%26purpose%3Dnotarization",
		consultationHref:
			"https://notario.ph/login?redirect=%2Fconsultation%3Fchat%3Dp0nYfcn4J5oZsff1kReIiff2apt48CKN",
		width: 1024,
		height: 1024,
	},
	{
		src: "/enp-campaigns/enp-campaign-7.webp",
		name: "Atty. Jamer",
		href: "https://notario.ph/login?redirect=%2Fconsultation%3Fchat%3DAXNyl3rsFfKMQA4Bb7gpef2H95e5xgdV",
		services: ["notarization", "consultation"],
		notarizationHref:
			"https://notario.ph/login?redirect=%2Fconsultation%3Fchat%3DAXNyl3rsFfKMQA4Bb7gpef2H95e5xgdV%26purpose%3Dnotarization",
		consultationHref:
			"https://notario.ph/login?redirect=%2Fconsultation%3Fchat%3DAXNyl3rsFfKMQA4Bb7gpef2H95e5xgdV",
		width: 1024,
		height: 1024,
	},
	{
		src: "/enp-campaigns/enp-campaign-8.webp",
		name: "Atty. Cortan",
		href: "https://notario.ph/login?redirect=%2Fconsultation%3Fchat%3DL8lbrlyp55Df8yeWx4ampDRE4x2j6JCG",
		services: ["notarization", "consultation"],
		notarizationHref:
			"https://notario.ph/login?redirect=%2Fconsultation%3Fchat%3DL8lbrlyp55Df8yeWx4ampDRE4x2j6JCG%26purpose%3Dnotarization",
		consultationHref:
			"https://notario.ph/login?redirect=%2Fconsultation%3Fchat%3DL8lbrlyp55Df8yeWx4ampDRE4x2j6JCG",
		width: 1024,
		height: 1024,
	},
	{
		src: "/enp-campaigns/enp-campaign-9.webp",
		name: "Atty. Mereria",
		href: "https://notario.ph/login?redirect=%2Fconsultation%3Fchat%3Dvoa53B43okmi7QVG2tRJCu4JK5WWBp5N",
		services: ["notarization", "consultation"],
		notarizationHref:
			"https://notario.ph/login?redirect=%2Fconsultation%3Fchat%3Dvoa53B43okmi7QVG2tRJCu4JK5WWBp5N%26purpose%3Dnotarization",
		consultationHref:
			"https://notario.ph/login?redirect=%2Fconsultation%3Fchat%3Dvoa53B43okmi7QVG2tRJCu4JK5WWBp5N",
		width: 1024,
		height: 1024,
	},
	{
		src: "/enp-campaigns/enp-campaign-10.webp",
		name: "Atty. Osial",
		href: "https://notario.ph/login?redirect=%2Fconsultation%3Fchat%3Dbb8MvkOhJLxjosKAWf8sm1nL9RnRezBW",
		services: ["notarization", "consultation"],
		notarizationHref:
			"https://notario.ph/login?redirect=%2Fconsultation%3Fchat%3Dbb8MvkOhJLxjosKAWf8sm1nL9RnRezBW%26purpose%3Dnotarization",
		consultationHref:
			"https://notario.ph/login?redirect=%2Fconsultation%3Fchat%3Dbb8MvkOhJLxjosKAWf8sm1nL9RnRezBW",
		width: 1024,
		height: 1024,
	},
	{
		src: "/enp-campaigns/enp-campaign-11.webp",
		name: "Atty. Labor",
		href: "https://notario.ph/login?redirect=%2Fconsultation%3Fchat%3DzYC4zZ6qNZUHSJxV1EOtvAdajv0ruWWs",
		services: ["notarization", "consultation"],
		notarizationHref:
			"https://notario.ph/login?redirect=%2Fconsultation%3Fchat%3DzYC4zZ6qNZUHSJxV1EOtvAdajv0ruWWs%26purpose%3Dnotarization",
		consultationHref:
			"https://notario.ph/login?redirect=%2Fconsultation%3Fchat%3DzYC4zZ6qNZUHSJxV1EOtvAdajv0ruWWs",
		width: 1024,
		height: 1024,
	},
	{
		src: "/enp-campaigns/enp-campaign-12.webp",
		name: "Atty. Recososa",
		href: "https://notario.ph/login?redirect=%2Fconsultation%3Fchat%3DodsRQkmPUOBlRz9Ke75wFEQ5sKPEjP50",
		services: ["notarization", "consultation"],
		notarizationHref:
			"https://notario.ph/login?redirect=%2Fconsultation%3Fchat%3DodsRQkmPUOBlRz9Ke75wFEQ5sKPEjP50%26purpose%3Dnotarization",
		consultationHref:
			"https://notario.ph/login?redirect=%2Fconsultation%3Fchat%3DodsRQkmPUOBlRz9Ke75wFEQ5sKPEjP50",
		width: 1024,
		height: 1024,
	},
]
