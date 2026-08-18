// Tunable constants for the triage subsystem (job-2 §8).

/** Max characters accepted for a single patient utterance (chat input cap). */
export const MAX_UTTERANCE_CHARS = 500;

/** Five-question cap (§8.2): the orchestrator asks at most this many clarifying
 *  questions before it is forced to conclude. */
export const MAX_QUESTIONS = 5;

/** L3 JSON parse policy (§8.2): one reprompt on unparseable output, then fall
 *  back to a safe YELLOW conclusion. */
export const L3_PARSE_RETRIES = 1;

/** Minimum L2 tree confidence required to conclude without consulting L3. The
 *  stub adapter always returns 0, so the orchestrator always falls through. */
export const TREE_CONFIDENCE_THRESHOLD = 0.6;
