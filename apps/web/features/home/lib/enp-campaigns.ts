/** Campaign artwork and QR destinations supplied by NotarioPH.
 * Every professional below was verified on 2026-12-01 to appear in both live public directories
 * (`/appointments/directory?purpose=notarization` and `?purpose=consultation`), and each poster's
 * QR code was decoded to confirm it points at the same professional as its links.
 *
 * Posters with the "Online Legal Consultation" artwork are consultation-only. Atty. Labor has both
 * a notarization poster and a consultation poster, so each poster is limited to its own tab.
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
		src: "/enp-campaigns/enp-campaign-coronado-consultation.webp",
		name: "Atty. Coronado",
		href: "https://notario.ph/login?redirect=%2Fconsultation%3Fchat%3DBT5iXZjNSIF4WS6A3yRGaulPQyGX5OXl",
		services: ["consultation"],
		notarizationHref:
			"https://notario.ph/login?redirect=%2Fconsultation%3Fchat%3DBT5iXZjNSIF4WS6A3yRGaulPQyGX5OXl%26purpose%3Dnotarization",
		consultationHref:
			"https://notario.ph/login?redirect=%2Fconsultation%3Fchat%3DBT5iXZjNSIF4WS6A3yRGaulPQyGX5OXl",
		width: 1024,
		height: 1024,
	},
	{
		src: "/enp-campaigns/enp-campaign-valendez-consultation.webp",
		name: "Atty. Valendez",
		href: "https://notario.ph/login?redirect=%2Fconsultation%3Fchat%3DseRRJ0cwUbMGBzNyhp1irmJGCcljLSsI",
		services: ["consultation"],
		notarizationHref:
			"https://notario.ph/login?redirect=%2Fconsultation%3Fchat%3DseRRJ0cwUbMGBzNyhp1irmJGCcljLSsI%26purpose%3Dnotarization",
		consultationHref:
			"https://notario.ph/login?redirect=%2Fconsultation%3Fchat%3DseRRJ0cwUbMGBzNyhp1irmJGCcljLSsI",
		width: 1024,
		height: 1024,
	},
	{
		src: "/enp-campaigns/enp-campaign-labor-consultation.webp",
		name: "Atty. Labor",
		href: "https://notario.ph/login?redirect=%2Fconsultation%3Fchat%3DzYC4zZ6qNZUHSJxV1EOtvAdajv0ruWWs",
		services: ["consultation"],
		notarizationHref:
			"https://notario.ph/login?redirect=%2Fconsultation%3Fchat%3DzYC4zZ6qNZUHSJxV1EOtvAdajv0ruWWs%26purpose%3Dnotarization",
		consultationHref:
			"https://notario.ph/login?redirect=%2Fconsultation%3Fchat%3DzYC4zZ6qNZUHSJxV1EOtvAdajv0ruWWs",
		width: 1024,
		height: 1024,
	},
	{
		src: "/enp-campaigns/enp-campaign-talip.webp",
		name: "Atty. Talip",
		href: "https://notario.ph/login?redirect=%2Fconsultation%3Fchat%3DGutbCtj3ECxZTjOriZO4EEMQ8Zby6mBx",
		services: ["notarization", "consultation"],
		notarizationHref:
			"https://notario.ph/login?redirect=%2Fconsultation%3Fchat%3DGutbCtj3ECxZTjOriZO4EEMQ8Zby6mBx%26purpose%3Dnotarization",
		consultationHref:
			"https://notario.ph/login?redirect=%2Fconsultation%3Fchat%3DGutbCtj3ECxZTjOriZO4EEMQ8Zby6mBx",
		width: 1024,
		height: 1024,
	},
	{
		src: "/enp-campaigns/enp-campaign-parrenas.webp",
		name: "Atty. Parreñas",
		href: "https://notario.ph/login?redirect=%2Fconsultation%3Fchat%3DTTJeYwNp3Dx45hGyDdjH3jI1qbqoS6AE",
		services: ["notarization", "consultation"],
		notarizationHref:
			"https://notario.ph/login?redirect=%2Fconsultation%3Fchat%3DTTJeYwNp3Dx45hGyDdjH3jI1qbqoS6AE%26purpose%3Dnotarization",
		consultationHref:
			"https://notario.ph/login?redirect=%2Fconsultation%3Fchat%3DTTJeYwNp3Dx45hGyDdjH3jI1qbqoS6AE",
		width: 1024,
		height: 1024,
	},
	{
		src: "/enp-campaigns/enp-campaign-paulino.webp",
		name: "Atty. Paulino",
		href: "https://notario.ph/login?redirect=%2Fconsultation%3Fchat%3DOupBVpvFxVzvaoektP4jzz9duaIFRAxj",
		services: ["notarization", "consultation"],
		notarizationHref:
			"https://notario.ph/login?redirect=%2Fconsultation%3Fchat%3DOupBVpvFxVzvaoektP4jzz9duaIFRAxj%26purpose%3Dnotarization",
		consultationHref:
			"https://notario.ph/login?redirect=%2Fconsultation%3Fchat%3DOupBVpvFxVzvaoektP4jzz9duaIFRAxj",
		width: 1024,
		height: 1024,
	},
	{
		src: "/enp-campaigns/enp-campaign-malik.webp",
		name: "Atty. Malik",
		href: "https://notario.ph/login?redirect=%2Fconsultation%3Fchat%3DlwOyXeWLtRZ2njBpMFYp7B0jnd4b8H53",
		services: ["notarization", "consultation"],
		notarizationHref:
			"https://notario.ph/login?redirect=%2Fconsultation%3Fchat%3DlwOyXeWLtRZ2njBpMFYp7B0jnd4b8H53%26purpose%3Dnotarization",
		consultationHref:
			"https://notario.ph/login?redirect=%2Fconsultation%3Fchat%3DlwOyXeWLtRZ2njBpMFYp7B0jnd4b8H53",
		width: 1024,
		height: 1024,
	},
	{
		src: "/enp-campaigns/enp-campaign-balunday.webp",
		name: "Atty. Balunday",
		href: "https://notario.ph/login?redirect=%2Fconsultation%3Fchat%3DsNE094TyEoInpVLYHK5KpSeRknGsVB9q",
		services: ["notarization", "consultation"],
		notarizationHref:
			"https://notario.ph/login?redirect=%2Fconsultation%3Fchat%3DsNE094TyEoInpVLYHK5KpSeRknGsVB9q%26purpose%3Dnotarization",
		consultationHref:
			"https://notario.ph/login?redirect=%2Fconsultation%3Fchat%3DsNE094TyEoInpVLYHK5KpSeRknGsVB9q",
		width: 1024,
		height: 1024,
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
		src: "/enp-campaigns/enp-campaign-castillo.webp",
		name: "Atty. Castillo",
		href: "https://notario.ph/login?redirect=%2Fconsultation%3Fchat%3DV3LMOUj0JuPong9oT9CdquFxL4OnTN3T",
		services: ["notarization", "consultation"],
		notarizationHref:
			"https://notario.ph/login?redirect=%2Fconsultation%3Fchat%3DV3LMOUj0JuPong9oT9CdquFxL4OnTN3T%26purpose%3Dnotarization",
		consultationHref:
			"https://notario.ph/login?redirect=%2Fconsultation%3Fchat%3DV3LMOUj0JuPong9oT9CdquFxL4OnTN3T",
		width: 1024,
		height: 1024,
	},
	{
		src: "/enp-campaigns/enp-campaign-tubog.webp",
		name: "Atty. Tubog",
		href: "https://notario.ph/login?redirect=%2Fconsultation%3Fchat%3DomZKZtKCCikvSXWtOb0Q8UAczbW4Lm3l",
		services: ["notarization", "consultation"],
		notarizationHref:
			"https://notario.ph/login?redirect=%2Fconsultation%3Fchat%3DomZKZtKCCikvSXWtOb0Q8UAczbW4Lm3l%26purpose%3Dnotarization",
		consultationHref:
			"https://notario.ph/login?redirect=%2Fconsultation%3Fchat%3DomZKZtKCCikvSXWtOb0Q8UAczbW4Lm3l",
		width: 1024,
		height: 1024,
	},
	{
		src: "/enp-campaigns/enp-campaign-wee.webp",
		name: "Atty. Wee",
		href: "https://notario.ph/login?redirect=%2Fconsultation%3Fchat%3D1yV0WtHewfYhKgoLzRDaFwQMixlwVmQ6",
		services: ["notarization", "consultation"],
		notarizationHref:
			"https://notario.ph/login?redirect=%2Fconsultation%3Fchat%3D1yV0WtHewfYhKgoLzRDaFwQMixlwVmQ6%26purpose%3Dnotarization",
		consultationHref:
			"https://notario.ph/login?redirect=%2Fconsultation%3Fchat%3D1yV0WtHewfYhKgoLzRDaFwQMixlwVmQ6",
		width: 1024,
		height: 1024,
	},
	{
		src: "/enp-campaigns/enp-campaign-ramos.webp",
		name: "Atty. Ramos",
		href: "https://notario.ph/login?redirect=%2Fconsultation%3Fchat%3DLGojK19hsMWbE8EdFx1mT4vPltIrZ7pZ",
		services: ["notarization", "consultation"],
		notarizationHref:
			"https://notario.ph/login?redirect=%2Fconsultation%3Fchat%3DLGojK19hsMWbE8EdFx1mT4vPltIrZ7pZ%26purpose%3Dnotarization",
		consultationHref:
			"https://notario.ph/login?redirect=%2Fconsultation%3Fchat%3DLGojK19hsMWbE8EdFx1mT4vPltIrZ7pZ",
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
		services: ["notarization"],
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
