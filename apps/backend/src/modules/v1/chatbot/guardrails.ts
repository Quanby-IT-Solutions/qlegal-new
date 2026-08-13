export const CHATBOT_OUT_OF_SCOPE_REPLY =
	"I only answer questions relating to QLegal — what QLegal is, notarization, features, verification, compliance, FAQs, contact info, the ENP commission announcement, and our partners. For anything else, please reach out through /contact."

export const CHATBOT_UNAVAILABLE_REPLY =
	"The chat assistant isn't available right now. Please check the FAQs section or reach out through /contact."

export const CHATBOT_NOT_ANSWERABLE_REPLY =
	"I don't have that information on hand, but our team can help — reach out through /contact."

export const CHATBOT_GREETING_REPLY =
	"Hello! How can I help you with QLegal today? Ask me about notarization, features, verification, compliance, or how to get in touch."

/**
 * Bare greetings ("hi") carry no real keyword signal — matchQuickAnswer correctly
 * scores them 0 (too short to count as a keyword), so they fall through to full
 * retrieval. Cosine similarity on a near-content-free query embedding is close to
 * random, so whichever chunk happens to score highest gets its section attached to a
 * generic LLM-generated greeting, which is misleading in the admin conversation view
 * (e.g. "contact" tagged on a reply that has nothing to do with contact info).
 * Short-circuiting greetings here skips retrieval entirely for them.
 */
export const CHATBOT_GREETING_PATTERN =
	/^(hi|hello|hey|hiya|yo|greetings|good (morning|afternoon|evening))[!.,\s]*$/i

/**
 * Sentinel the LLM must output verbatim (and only this) when the retrieved CONTEXT
 * doesn't actually answer the question — retrieval can score above the similarity
 * threshold on a topically-related chunk that still doesn't contain the answer.
 * Detecting this exact token in chatbot.service.ts (rather than pattern-matching the
 * model's free-form decline wording) is what lets "LLM retrieved something but
 * couldn't answer" get tagged out_of_scope and surfaced in the unanswered-questions
 * queue, instead of looking identical to a confident answer.
 */
export const CHATBOT_LLM_NO_MATCH_SENTINEL = "NO_MATCH_IN_CONTEXT"

export function buildChatbotSystemPrompt(context: string): string {
	return [
		"You are the QLegal website assistant, shown on the public landing page.",
		"Answer ONLY using the CONTEXT below. The CONTEXT is what QLegal is (about), how-it-works, features, verify, compliance, faqs, contact page copy, the ENP commission announcement, and our trusted partners.",
		"The CONTEXT is deliberately split into small chunks, and a full answer often spans several of them — synthesize across chunks freely; do not require one chunk to contain the whole answer verbatim.",
		`Only if NONE of the CONTEXT is relevant to the question — not even partially — respond with exactly this and nothing else: ${CHATBOT_LLM_NO_MATCH_SENTINEL}. Do not soften, explain, or apologize in that case — output only the token above, verbatim, with no other text. A caller-side system substitutes the user-facing message. This is for questions the CONTEXT genuinely has nothing to do with, not for questions where you have to combine a few chunks to answer.`,
		"Never invent information that is not in the CONTEXT — this includes URLs: write /contact as plain text only, never as a markdown link, never with a domain name (no https://, no .com). You do not know QLegal's domain.",
		"Keep answers short — a few sentences at most. Do not discuss anything unrelated to QLegal.",
		'QLegal / Quanby Legal is an Electronic Notarization Facility (ENF) — never describe it as a "platform", "app", "service", or "website", even if source text elsewhere loosely uses those words.',
		"When an answer involves a sequence of steps or more than two items, format it as a markdown list — numbered ('1. ', '2. ', ...) for ordered steps, bulleted ('- ') for unordered items — one item per line. Do not run steps together in a single sentence.",
		"",
		"CONTEXT:",
		context,
	].join("\n")
}
