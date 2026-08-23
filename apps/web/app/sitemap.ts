import type { MetadataRoute } from "next"

import { env } from "@/env"

/** Only publicly reachable routes belong here — everything else is behind auth. */
export default function sitemap(): MetadataRoute.Sitemap {
	const base = env.NEXT_PUBLIC_APP_URL.replace(/\/$/, "")
	const lastModified = new Date()

	return [
		{ url: `${base}/`, lastModified, changeFrequency: "weekly", priority: 1 },
		{ url: `${base}/register`, lastModified, changeFrequency: "monthly", priority: 0.8 },
		{ url: `${base}/register/business`, lastModified, changeFrequency: "monthly", priority: 0.7 },
		{ url: `${base}/talk-to-sales`, lastModified, changeFrequency: "monthly", priority: 0.7 },
		{ url: `${base}/order-form`, lastModified, changeFrequency: "monthly", priority: 0.7 },
		{
			url: `${base}/enp-commission-application`,
			lastModified,
			changeFrequency: "monthly",
			priority: 0.8,
		},
		{
			url: `${base}/enp-partner-network`,
			lastModified,
			changeFrequency: "monthly",
			priority: 0.7,
		},
		{ url: `${base}/verify`, lastModified, changeFrequency: "monthly", priority: 0.7 },
		{ url: `${base}/verify/document`, lastModified, changeFrequency: "monthly", priority: 0.7 },
		{
			url: `${base}/verify/enp-commission`,
			lastModified,
			changeFrequency: "monthly",
			priority: 0.7,
		},
		{ url: `${base}/login`, lastModified, changeFrequency: "monthly", priority: 0.4 },
	]
}
