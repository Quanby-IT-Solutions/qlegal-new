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
