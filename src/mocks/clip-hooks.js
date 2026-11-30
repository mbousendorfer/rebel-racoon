// FS clipFreeExplo — what prod's highlight model returns beside a clip's range
// and the proto's seeds don't carry: `hook` (prod's titleVertical, a 5–8 word
// line for the vertical feed, ≤ 40 chars), two more hooks to pick from in the
// editor (exploration: prod writes one), and the teaser when the model gave
// one (2–5 s from the middle or the end of the clip, ms from the clip's start).
// `said`: what the clip says, for the synthetic transcript (the real words
// would come from prod's words.json, with its keyword flags).
// One entry per seeded clip, in the seed's order (mocks/videos.js).

export const clipHooks = {
  "vid-social-podcast": [
    {
      hook: "Posting more is killing your reach",
      ideas: ["Stop posting every day", "Less posting, more reach"],
      said: "Honestly, posting every day doesn’t buy you reach. It buys you fatigue. Your audience stops reading, and the algorithm notices before you do. Post less, and make each one count.",
      teaser: { startMs: 24000, endMs: 28000 },
    },
    {
      hook: "Report this one number, nothing else",
      ideas: ["Your client's boss wants one metric", "Ditch the vanity metrics"],
      said: "When a client asks for a report, they don’t want forty charts. Find the one number their boss asks about on Monday. Report that, and explain why it moved.",
    },
    {
      hook: "How small social teams stay sane",
      ideas: ["Your social team is burning out", "Quiet hours saved our team"],
      said: "We were three people answering everything, all the time. So we set rotations, and quiet hours nobody breaks. The shared inbox means nobody carries it alone.",
      teaser: { startMs: 41000, endMs: 45000 },
    },
    {
      hook: "Never argue in the comments",
      ideas: ["Reply once, then take it private", "The rule for angry comments"],
      said: "Someone attacks you in the comments. You reply once, in public, calmly. Then you say: let’s sort this out in private. You never argue in a thread.",
      teaser: { startMs: 30000, endMs: 33000 },
    },
    {
      hook: "AI won't replace community managers",
      ideas: ["What AI does to your inbox", "The CM job is changing"],
      said: "AI drafts the replies, sure. But the judgment stays with the community manager. What changes is the boring part goes away, and the human part gets bigger.",
    },
    {
      hook: "Ask these three before publishing",
      ideas: ["Three questions, every post", "Don't hit publish yet"],
      said: "Before you hit publish, ask three things. Who is this for? What do I want them to do? Would I stop scrolling for it? If one answer is no, wait.",
    },
    {
      hook: "Prove social ROI in one slide",
      ideas: ["Social ROI, no spreadsheet", "The ROI slide your boss reads"],
      said: "You don’t need a spreadsheet to prove ROI. Pick the leads that came from social, put a value on them, and show the trend. One slide, every month.",
      teaser: { startMs: 28000, endMs: 32000 },
    },
    {
      hook: "Why B2B lives on LinkedIn",
      ideas: ["LinkedIn beats every network for B2B", "Where B2B buyers scroll"],
      said: "For B2B, LinkedIn wins, and it’s not close. That’s where your buyers read on their phone between meetings. Everything else is a bonus.",
    },
    {
      hook: "Founders get video wrong",
      ideas: ["The founder video mistake", "Stop scripting your videos"],
      said: "Founders over-script their videos. They read lines, and it shows. Just talk to the camera like you talk to a customer. Imperfect is fine.",
    },
    {
      hook: "Hire judgment, teach the tools",
      ideas: ["Your first social hire", "What to look for in a social manager"],
      said: "For your first social hire, hire for judgment and writing. The tools you can teach in a week. Taste and good sense, you can’t.",
    },
  ],
  "vid-journey-panel": [
    {
      hook: "A church opened its doors",
      ideas: ["They sheltered strangers", "Why they said yes"],
      said: "People knocked on the church door with nowhere to go. We had to decide that night. And we said yes, we’ll take them in.",
    },
    {
      hook: "Every family got to stay",
      ideas: ["Nobody expected this ending", "What happened to the families"],
      said: "In the end, every single family we protected was allowed to stay. Nobody expected that. Not even us.",
      teaser: { startMs: 12000, endMs: 15000 },
    },
    {
      hook: "Then came the investigation",
      ideas: ["Protecting people had a price", "The pastor was investigated"],
      said: "But protecting them came at a price. An investigation was opened against the pastor. And the question was: was it worth it?",
      teaser: { startMs: 11000, endMs: 14000 },
    },
  ],
};
