// FS chatFirstPosts — the posts that already left a chat, for Publishing (P3d)
// and the cards that read where their post went (P3a, publishingOf).
// Seed data only — no network, no persistence, no randomness (dates are
// relative to today). Re-exported by ../mocks.js, which stays the single import
// path. Read by schedule-store only under the flag with aPub OFF, on top of the
// ten scheduled entries of mocks/schedule.js. Ids cite seeded chats and drafts
// (mocks/sessions.js, mocks/posts.js) without importing them.
//
// Shape: schedule-store's post (its header), origin { kind: "chat", sessionId,
// postId } for one written in a chat.

function seedChatFirstPosts() {
  const at = (daysFromNow, hour, minute = 0) => {
    const d = new Date();
    d.setDate(d.getDate() + daysFromNow);
    d.setHours(hour, minute, 0, 0);
    return d.getTime();
  };
  // The next Tuesday after today: Riverside's seeded draft says « Tue · 9:30 ».
  const nextTuesday = (2 - new Date().getDay() + 7) % 7 || 7;
  const post = (id, fields) => ({
    id,
    groupId: id,
    profileId: null,
    media: [],
    format: "feed",
    labels: [],
    categoryId: null,
    queueId: null,
    assigneeIds: [],
    createdBy: "u-me",
    failure: null,
    history: [],
    ...fields,
  });
  return [
    post("cfp-pub-riv-4", {
      network: "linkedin",
      playbookId: "ctx-customer",
      status: "scheduled",
      when: at(nextTuesday, 9, 30),
      text: "Spreadsheet chaos → one workflow, in six weeks. The Riverside arc, told with the before/after metrics they tracked themselves.",
      origin: { kind: "chat", sessionId: "s-riverside", postId: "post-riv-4" },
    }),
    post("cfp-pub-acme-1", {
      network: "x",
      playbookId: "ctx-acme",
      status: "unapproved",
      when: null,
      assigneeIds: ["u-lea"],
      text: "Your Q2 plan isn't a plan, it's a wish list — unless every objective names the single signal you'll watch weekly.",
      origin: { kind: "chat", sessionId: "s-acme-launch", postId: "post-acme-1" },
    }),
    post("cfp-pub-acme-fb", {
      network: "facebook",
      playbookId: "ctx-acme",
      status: "scheduled",
      when: at(3, 13),
      text: "Q2 is here. Three things we're shipping, and the one number we'll watch every week.",
      origin: { kind: "manual" },
    }),
    post("cfp-pub-noba-draft", {
      network: "instagram",
      playbookId: "ctx-noba",
      status: "draft",
      when: null,
      text: "Behind the bar: how we pick a single-origin for the month.",
      origin: { kind: "manual" },
    }),
  ];
}

export const CHAT_FIRST_POSTS = seedChatFirstPosts();
