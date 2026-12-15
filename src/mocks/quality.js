// FS chatFirstPosts — the quality scores a draft is written with: prod's
// QualityScores (content/studio libs/studio/posts/model generated-post.model.ts),
// shown in the post editor (chat-first/post-editor.js). Scores out of 10; the
// feedback is the scorer's, one or two sentences.
// Seed data only. Re-exported by ../mocks.js.
//
// QUALITY_SEEDS: the seeded drafts, by id (their first version).
// QUALITY_FEEDBACK: what a written or rewritten draft gets, by score and band
// (chat-first/model.js qualityOf picks one, the same for the same version).

export const QUALITY_SEEDS = {
  "post-acme-1": {
    toneScore: 8,
    toneFeedback: "Short, declarative sentences and one hashtag, as the voice asks. The opening line could be plainer.",
    practicesScore: 9,
    practicesFeedback: "A strong first line and a single takeaway. Fits X's length with room for a reply.",
    sourceFidelityScore: 9,
    sourceFidelityFeedback: "The weekly proof point comes straight from the offsite notes.",
  },
  "post-acme-2": {
    toneScore: 7,
    toneFeedback: "Plain and direct. “Short version of today's offsite” reads like an internal memo, not the brand.",
    practicesScore: 5,
    practicesFeedback: "No picture: Instagram won't publish it. The hashtags sit well at the end.",
    sourceFidelityScore: 8,
    sourceFidelityFeedback: "Matches the notes on dropping quarterly OKRs. “Ships faster” isn't in the source.",
  },
  "post-acme-3": {
    toneScore: 9,
    toneFeedback: "First person, concrete, no buzzwords: the voice's own rules.",
    practicesScore: 8,
    practicesFeedback: "The carousel carries the three constraints. A question at the end would invite comments.",
    sourceFidelityScore: 10,
    sourceFidelityFeedback: "The three constraints are named as in the retro notes.",
  },
  "post-acme-4": {
    toneScore: 6,
    toneFeedback:
      "“More instructive than the keynote itself” is a claim the voice avoids. The list of cuts sounds right.",
    practicesScore: 4,
    practicesFeedback: "Too long for X: it won't publish until it's shorter. Two posts' worth of ideas in one.",
    sourceFidelityScore: 7,
    sourceFidelityFeedback: "The cuts match the keynote. “What each one cost us” isn't in the transcript.",
  },
};

export const QUALITY_FEEDBACK = {
  tone: {
    pass: [
      "Sentences and word choice follow the voice closely.",
      "Direct and concrete, as the voice asks. Nothing reads off-brand.",
    ],
    warn: [
      "Mostly on voice. One or two phrases are more formal than the voice's usual register.",
      "The structure fits the voice. The closing line drifts into a slogan the voice avoids.",
    ],
    fail: ["Reads generic: the voice's rules aren't followed in the opening or the close."],
  },
  practices: {
    pass: [
      "A clear hook, one idea, and a length that fits the network.",
      "Strong first line, scannable paragraphs, hashtags kept to a few.",
    ],
    warn: [
      "The hook comes in the second sentence. Moving it up would stop more scrolls.",
      "Good length. No call to reply or act at the end.",
    ],
    fail: ["No hook, and the main point is buried in the last paragraph."],
  },
  fidelity: {
    pass: ["Every claim traces back to the source.", "Stays on the source's topic and its facts."],
    warn: ["On topic. One figure isn't in the source.", "Follows the source, with one claim it doesn't support."],
    fail: ["Drifts from the source: its main point isn't there."],
  },
};
