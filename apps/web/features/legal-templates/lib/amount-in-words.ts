const ONES = [
	"",
	"ONE",
	"TWO",
	"THREE",
	"FOUR",
	"FIVE",
	"SIX",
	"SEVEN",
	"EIGHT",
	"NINE",
	"TEN",
	"ELEVEN",
	"TWELVE",
	"THIRTEEN",
	"FOURTEEN",
	"FIFTEEN",
	"SIXTEEN",
	"SEVENTEEN",
	"EIGHTEEN",
	"NINETEEN",
]
const TENS = ["", "", "TWENTY", "THIRTY", "FORTY", "FIFTY", "SIXTY", "SEVENTY", "EIGHTY", "NINETY"]
const SCALES = ["", "THOUSAND", "MILLION", "BILLION", "TRILLION"]

function smallNumberWordValue(word: string) {
	const ones = ONES.indexOf(word)
	if (ones > 0) return ones

	const tens = TENS.indexOf(word)
	return tens >= 2 ? tens * 10 : null
}

function underThousandFromWords(words: string[]): bigint | null {
	if (words.length === 0) return null
	if (words.length === 1 && words[0] === "ZERO") return 0n

	let value = 0
	let rest = words
	if (words[1] === "HUNDRED") {
		const hundreds = smallNumberWordValue(words[0]!)
		if (!hundreds || hundreds > 9) return null
		value = hundreds * 100
		rest = words.slice(2)
	} else if (words.includes("HUNDRED")) {
		return null
	}

	if (rest.length === 0) return BigInt(value)
	if (rest.length === 1) {
		const remainder = smallNumberWordValue(rest[0]!)
		if (remainder === null || (remainder === 0 && value > 0)) return null
		return BigInt(value + remainder)
	}
	if (rest.length === 2) {
		const tens = smallNumberWordValue(rest[0]!)
		const ones = smallNumberWordValue(rest[1]!)
		if (tens === null || tens < 20 || tens % 10 !== 0 || ones === null || ones < 1 || ones > 9) {
			return null
		}
		return BigInt(value + tens + ones)
	}

	return null
}

function integerFromWords(input: string): bigint | null {
	const words = input
		.toUpperCase()
		.replace(/[,\-]/g, " ")
		.trim()
		.split(/\s+/)
		.filter(word => word && word !== "AND")
	if (words.length === 0) return null
	if (words.length === 1 && words[0] === "ZERO") return 0n

	let total = 0n
	let group: string[] = []
	let previousScale = Number.POSITIVE_INFINITY

	for (const word of words) {
		const scaleIndex = SCALES.indexOf(word)
		if (scaleIndex <= 0) {
			group.push(word)
			continue
		}

		const scale = 1000n ** BigInt(scaleIndex)
		if (Number(scale) >= previousScale) return null
		const groupValue = underThousandFromWords(group)
		if (groupValue === null || groupValue === 0n) return null
		total += groupValue * scale
		group = []
		previousScale = Number(scale)
	}

	if (group.length > 0) {
		const groupValue = underThousandFromWords(group)
		if (groupValue === null) return null
		total += groupValue
	}

	return total < 10n ** 15n ? total : null
}

function underThousandInWords(value: number): string {
	const hundreds = Math.floor(value / 100)
	const rest = value % 100
	const words: string[] = []
	if (hundreds) words.push(`${ONES[hundreds]} HUNDRED`)
	if (rest >= 20)
		words.push(rest % 10 ? `${TENS[Math.floor(rest / 10)]}-${ONES[rest % 10]}` : TENS[rest / 10]!)
	else if (rest) words.push(ONES[rest]!)
	return words.join(" ")
}

function integerInWords(value: bigint): string {
	if (value === 0n) return "ZERO"
	const groups: string[] = []
	let remaining = value
	let scale = 0
	while (remaining > 0n) {
		const group = Number(remaining % 1000n)
		if (group)
			groups.unshift([underThousandInWords(group), SCALES[scale]].filter(Boolean).join(" "))
		remaining /= 1000n
		scale += 1
	}
	return groups.join(" ")
}

/** "1,250" → "ONE THOUSAND TWO HUNDRED FIFTY". Empty string unless it is a whole number. */
export function wholeNumberInWords(input: string): string {
	const digits = input.replace(/,/g, "").trim()
	if (!/^\d{1,15}$/.test(digits)) return ""
	return integerInWords(BigInt(digits))
}

/** Parses an amount like "PHP 650,000.50" or "₱1,200". Returns null when it is not a valid amount. */
export function parsePesoAmount(input: string): { pesos: bigint; centavos: number } | null {
	const cleaned = input.replace(/php|₱|p|,|\s/gi, "")
	const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(cleaned)
	if (!match) return null
	const pesos = BigInt(match[1]!)
	if (pesos >= 10n ** 15n) return null
	return { pesos, centavos: Number((match[2] ?? "0").padEnd(2, "0")) }
}

/**
 * Cleans an amount while it is typed: digits only, thousands grouped with commas, and one "."
 * with up to 2 decimals. "1234567.891" → "1,234,567.89"; a trailing "." is kept so it can be typed.
 */
export function sanitizePesoAmountInput(input: string): string {
	const [rawWhole = "", ...fraction] = input.replace(/[^\d.]/g, "").split(".")
	const digits = rawWhole.replace(/^0+(?=\d)/, "")
	const whole = digits.replace(/\B(?=(\d{3})+(?!\d))/g, ",")
	return fraction.length > 0 ? `${whole || "0"}.${fraction.join("").slice(0, 2)}` : whole
}

/** "650000.2" → "SIX HUNDRED FIFTY THOUSAND PESOS AND TWENTY CENTAVOS". Empty string when unparseable. */
export function pesoAmountInWords(input: string): string {
	const amount = parsePesoAmount(input)
	if (!amount) return ""
	const pesos = `${integerInWords(amount.pesos)} ${amount.pesos === 1n ? "PESO" : "PESOS"}`
	if (!amount.centavos) return pesos
	const centavos = `${integerInWords(BigInt(amount.centavos))} ${amount.centavos === 1 ? "CENTAVO" : "CENTAVOS"}`
	return amount.pesos === 0n ? centavos : `${pesos} AND ${centavos}`
}

/** Parses a peso amount written in words into grouped figures, including optional centavos. */
export function pesoAmountFromWords(input: string): string | null {
	const value = input
		.toUpperCase()
		.trim()
		.replace(/\s+ONLY$/, "")
	if (!value) return null

	const decimal = /^(.*)\s+AND\s+(.+?)\s+CENTAVOS?$/.exec(value)
	let pesos = 0n
	let centavos = 0

	if (decimal) {
		const pesoWords = decimal[1]!.replace(/\s+PESOS?$/, "").trim()
		const pesoValue = integerFromWords(pesoWords)
		const centavoValue = integerFromWords(decimal[2]!)
		if (pesoValue === null || centavoValue === null || centavoValue > 99n) return null
		pesos = pesoValue
		centavos = Number(centavoValue)
	} else if (/\s+CENTAVOS?$/.test(value)) {
		const centavoWords = value.replace(/\s+CENTAVOS?$/, "").trim()
		const centavoValue = integerFromWords(centavoWords)
		if (centavoValue === null || centavoValue < 1n || centavoValue > 99n) return null
		centavos = Number(centavoValue)
	} else {
		const pesoWords = value.replace(/\s+PESOS?$/, "").trim()
		const pesoValue = integerFromWords(pesoWords)
		if (pesoValue === null) return null
		pesos = pesoValue
	}

	const amount = formatPesoAmount(`${pesos}.${String(centavos).padStart(2, "0")}`)
	return parsePesoAmount(amount) ? amount : null
}

/** "650000.5" → "650,000.50". Returns the input unchanged when unparseable. */
export function formatPesoAmount(input: string): string {
	const amount = parsePesoAmount(input)
	if (!amount) return input
	const pesos = amount.pesos.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",")
	return `${pesos}.${String(amount.centavos).padStart(2, "0")}`
}

/** How the amount reads in the document: "PHP 650,000.50". */
export function pesoAmountLabel(input: string): string {
	return parsePesoAmount(input) ? `PHP ${formatPesoAmount(input)}` : input
}
