export type FilterTermSeed = {
	term: string
	language: "en" | "tl" | "ceb" | "ilo" | "hil" | "other"
	category: "profanity" | "slur" | "competitor"
	action: "mask" | "block"
}

export const LDNOOBW_FALLBACK: Record<"en" | "tl", string[]> = {
	en: [
		"ass",
		"asshole",
		"bastard",
		"bitch",
		"bullshit",
		"crap",
		"damn",
		"dick",
		"fuck",
		"piss",
		"shit",
	],
	tl: ["gago", "gaga", "tangina", "putangina", "puta", "ulol", "tarantado", "lintik"],
}

export const CURATED_FILTER_TERMS: FilterTermSeed[] = [
	{ term: "tiwala", language: "other", category: "competitor", action: "block" },
	{ term: "unawa", language: "other", category: "competitor", action: "block" },
	{ term: "yawa", language: "ceb", category: "profanity", action: "mask" },
	{ term: "bilat", language: "ceb", category: "profanity", action: "mask" },
	{ term: "pisti", language: "ceb", category: "profanity", action: "mask" },
	{ term: "buang", language: "ceb", category: "profanity", action: "mask" },
	{ term: "animal", language: "tl", category: "profanity", action: "mask" },
	{ term: "hinayupak", language: "tl", category: "profanity", action: "mask" },
	{ term: "ukinnam", language: "ilo", category: "profanity", action: "mask" },
	{ term: "leche", language: "tl", category: "profanity", action: "mask" },
]
