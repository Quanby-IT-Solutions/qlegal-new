#!/usr/bin/env node
/**
 * OBS-2 — the OBJ-03 funnel specification and alert thresholds.
 *
 * OBS-2 wires an analytics **vendor** over OBS-1's instrumentation and stands up the OBJ-03
 * dashboard and production alerting. No vendor is selected, so the wiring cannot be done —
 * but the thing a vendor has to be configured *with* can be, and it is the part that carries
 * the product decisions rather than the integration work.
 *
 * This emits the funnel definition — which events, in which order, what each stage measures,
 * and which threshold should page someone — derived from OBS-1's event dictionary. It fails
 * when a stage names an event the app cannot emit, which is what stops the specification
 * describing a dashboard nobody can build.
 *
 * ## The one number this cannot supply
 *
 * OBJ-03's target onboarding completion rate is **Annex E open item #3** and unanswered. The
 * spec states every stage and every alert condition; the target itself is left explicitly
 * blank rather than guessed at, because a funnel measured against an invented number is
 * worse than an unmeasured funnel — it produces confident reports about a goal nobody set.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..")
export const EVENT_SOURCE = join(
	ROOT,
	"apps",
	"mobile",
	"lib",
	"core",
	"analytics",
	"analytics_event.dart"
)
export const SPEC_PATH = join(ROOT, "apps", "mobile", "build", "evidence", "obs-2", "obj-03-funnel-spec.md")

/** Every event name OBS-1 publishes. The specification's vocabulary. */
export function publishedEvents(source = readFileSync(EVENT_SOURCE, "utf8")) {
	return new Set([...source.matchAll(/'([a-z_]+)'/g)].map(m => m[1]))
}

/**
 * The OBJ-03 onboarding funnel, stage by stage.
 *
 * Ordered as the user experiences it, which is the only order a drop-off number means
 * anything in. `flow`/`step` identify the stage inside `step_viewed`; the funnel is built
 * from one event with a step filter rather than ten bespoke events, because a dictionary
 * that grows an event per screen is one nobody can keep in step with the app.
 */
export const FUNNEL = [
	{ stage: "Welcome seen", event: "step_viewed", step: "welcome", note: "First launch. The denominator." },
	{ stage: "Intent chosen", event: "step_viewed", step: "choose_option", note: "FR-ON-03's four intents." },
	{ stage: "Name entered", event: "step_completed", step: "your_name", note: null },
	{ stage: "Email entered", event: "step_completed", step: "your_email", note: null },
	{ stage: "Email verified", event: "step_completed", step: "verify_email", note: "First server round trip; expect the largest single drop." },
	{ stage: "Consent given", event: "step_completed", step: "identity_intro", note: "SEC-08 consent. A drop here is a copy problem, not a technical one." },
	{ stage: "ID captured", event: "step_completed", step: "id_capture", note: "Watch `step_retried` here — ONB-8 allows three attempts." },
	{ stage: "Liveness passed", event: "step_completed", step: "liveness", note: "The hardest step for the senior cohort (R-09)." },
	{ stage: "Onboarding complete", event: "step_completed", step: "success", note: "The numerator. OBJ-03's completion rate." },
]

/** The downstream funnel, once a user has an account. */
export const CONVERSION = [
	{ stage: "Document submitted", event: "document_submitted", step: null, note: "DOC-1." },
	{ stage: "Request submitted", event: "request_submitted", step: null, note: "REQ-1." },
	{ stage: "Payment initiated", event: "payment_initiated", step: null, note: "REQ-2." },
	{ stage: "Payment succeeded", event: "payment_succeeded", step: null, note: "Against `payment_failed` — the pair is the payment health signal." },
	{ stage: "Session joined", event: "session_joined", step: null, note: "VID-1." },
	{ stage: "Signature applied", event: "signature_applied", step: null, note: "VID-2." },
	{ stage: "Document delivered", event: "document_delivered", step: null, note: "DEL-1. End to end." },
]

/**
 * What should wake somebody up.
 *
 * Every threshold is expressed against a **rate over a window**, never a raw count: a count
 * alarm fires on a busy Tuesday and stays silent through a quiet outage.
 */
export const ALERTS = [
	{
		name: "Onboarding completion collapse",
		condition: "Welcome→Complete rate falls more than 30% below its own 7-day median, over 2 hours",
		severity: "page",
		why: "The product's stated objective. A code change is the usual cause and it is reversible.",
	},
	{
		name: "Verification-step failure spike",
		condition: "`step_retried` on `id_capture` or `liveness` exceeds 3× its 7-day median over 1 hour",
		severity: "page",
		why: "The KYC provider degrading looks exactly like this and nothing else does (R-04).",
	},
	{
		name: "Payment failure rate",
		condition: "`payment_failed` / (`payment_initiated`) exceeds 10% over 30 minutes",
		severity: "page",
		why: "Money. A provider outage must not be discovered from support calls.",
	},
	{
		name: "Crash-free sessions",
		condition: "`app_crash` sessions exceed 0.5% over 1 hour",
		severity: "page",
		why: "NFR-REL's stability target; also the store's own quality threshold.",
	},
	{
		name: "Delivery stall",
		condition: "`signature_applied` without a matching `document_delivered` within 24 hours exceeds 5%",
		severity: "ticket",
		why: "A stuck notarization is invisible to the user until they go looking, which is worse than an error.",
	},
	{
		name: "Help-invocation spike",
		condition: "`help_invoked` exceeds 2× its 7-day median on any single screen over 4 hours",
		severity: "ticket",
		why: "The cheapest early warning there is: users tell you a screen is broken by asking for help on it.",
	},
]

/** Stages naming an event the app cannot emit. */
export function findUnpublishedEvents(stages, events = publishedEvents()) {
	return stages.filter(stage => !events.has(stage.event)).map(stage => stage.stage)
}

export function renderSpec() {
	const lines = [
		"# OBJ-03 funnel specification and alert thresholds (OBS-2)",
		"",
		"Generated by `scripts/mobile/funnel-spec.mjs`. **Do not edit by hand** — it is rewritten",
		"on every `pnpm --filter @repo/mobile verify`.",
		"",
		"OBS-2 wires an analytics **vendor** over OBS-1's instrumentation. No vendor is selected,",
		"so the wiring cannot be done — but what a vendor must be *configured with* can be, and it",
		"is the half that carries the product decisions rather than the integration work. Every",
		"event below is emitted by the app today; the generator fails if a stage names one that",
		"is not in OBS-1's dictionary.",
		"",
		"## The target is deliberately blank",
		"",
		"OBJ-03's onboarding completion **target** is Annex E open item **#3** and unanswered. Every",
		"stage and every alert condition is specified; the number to measure against is left blank",
		"rather than guessed at. A funnel measured against an invented target is worse than an",
		"unmeasured funnel — it produces confident reports about a goal nobody set.",
		"",
		"## Onboarding funnel",
		"",
		"Built from **one event with a step filter**, not ten bespoke events: a dictionary that",
		"grows an event per screen is one nobody keeps in step with the app.",
		"",
		"| # | Stage | Event | Step | Note |",
		"|---|---|---|---|---|",
	]
	FUNNEL.forEach((s, i) => {
		lines.push(
			`| ${i + 1} | ${s.stage} | \`${s.event}\` | ${s.step ? `\`${s.step}\`` : "—"} | ${s.note ?? "—"} |`
		)
	})
	lines.push(
		"",
		"## Conversion funnel (after onboarding)",
		"",
		"| # | Stage | Event | Note |",
		"|---|---|---|---|"
	)
	CONVERSION.forEach((s, i) => {
		lines.push(`| ${i + 1} | ${s.stage} | \`${s.event}\` | ${s.note ?? "—"} |`)
	})
	lines.push(
		"",
		"## Alert thresholds",
		"",
		"Every threshold is a **rate over a window**, never a raw count: a count alarm fires on a",
		"busy Tuesday and stays silent through a quiet outage.",
		"",
		"| Alert | Condition | Severity | Why this one |",
		"|---|---|---|---|"
	)
	for (const a of ALERTS) {
		lines.push(`| ${a.name} | ${a.condition} | **${a.severity}** | ${a.why} |`)
	}
	lines.push(
		"",
		"## Consent, and what it means for the numbers",
		"",
		"OBS-1 gates every event behind consent, and consent defaults to **off**. The funnel",
		"therefore measures consenting users, not all users, and the dashboard must say so —",
		"reporting a consented sample as a population is the mistake this note exists to prevent.",
		"`WN-019` records the decision and its cost.",
		"",
		"No event carries a name, an email or a document title. `analytics-gate.mjs` enforces the",
		"dictionary and fails on any network path out of the analytics layer, so a vendor SDK",
		"cannot be wired in anywhere except behind OBS-1's sink.",
		"",
	)
	return lines.join("\n")
}

function main() {
	const events = publishedEvents()
	const broken = [
		...findUnpublishedEvents(FUNNEL, events),
		...findUnpublishedEvents(CONVERSION, events),
	]

	mkdirSync(dirname(SPEC_PATH), { recursive: true })
	writeFileSync(SPEC_PATH, renderSpec())

	if (broken.length > 0) {
		console.error("\n✗ OBS-2 funnel specification names events the app cannot emit\n")
		for (const stage of broken) console.error(`  ✗ "${stage}"`)
		console.error(
			"\n  A specification describing a dashboard nobody can build is worse than none:\n" +
				"  it gets configured, shows zero, and the zero is read as a product failure.\n"
		)
		process.exit(1)
	}

	console.log(
		`✓ OBJ-03 / OBS-2 — funnel spec written: ${FUNNEL.length} onboarding stage(s), ` +
			`${CONVERSION.length} conversion stage(s), ${ALERTS.length} alert(s); all events published`
	)
	console.log("  · the completion target itself is Annex E open item #3 and left blank")
	console.log(`  spec → ${SPEC_PATH.replace(`${ROOT}/`, "")}`)
	if (!existsSync(SPEC_PATH)) process.exit(1)
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main()
