// All prototype data — hardcoded, no network, no persistence, no randomness.
//
// One file per domain under `mocks/`; this barrel is the single import path,
// so every consumer keeps `from "./mocks.js?v=3426"`. The domains are self-contained:
// nothing under mocks/ reads anything from a sibling, which is what makes the
// split safe to keep.

export * from "./mocks/sessions.js?v=3426";
export * from "./mocks/top-posts.js?v=3426";
export * from "./mocks/sources.js?v=3426";
export * from "./mocks/ideas.js?v=3426";
export * from "./mocks/playbooks.js?v=3426";
export * from "./mocks/topics.js?v=3426";
export * from "./mocks/posts.js?v=3426";
export * from "./mocks/threads.js?v=3426";
export * from "./mocks/schedule.js?v=3426";
export * from "./mocks/connectors.js?v=3426";
export * from "./mocks/social.js?v=3426";
export * from "./mocks/objectives.js?v=3426";
export * from "./mocks/voice-networks.js?v=3426";
export * from "./mocks/videos.js?v=3426";
export * from "./mocks/clip-hooks.js?v=3426";
export * from "./mocks/translations.js?v=3426";
export * from "./mocks/mentions.js?v=3426";
export * from "./mocks/agentic-inbox.js?v=3426";
export * from "./mocks/apub.js?v=3426";
export * from "./mocks/chat-first.js?v=3426";
export * from "./mocks/quality.js?v=3426";
