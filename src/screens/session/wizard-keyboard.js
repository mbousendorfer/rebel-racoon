// Keyboard binding for the wizard picker (sidebar-wizard /
// inline-question modes) that overlays the assistant panel.
//
// Extracted from session.js (Lot H+) — the original block ran on every
// refresh of the assistant aside and lived inline. Pulling it out
// keeps the dispatch (which mode is active?) close to the wizard
// modules it talks to, while session.js only needs to call
// rebindWizardKeyboard(aside, sessionId) on (re-)render.
//
// Public API:
//   rebindWizardKeyboard(aside, sessionId) — call after every aside
//     swap. No-op if no wizard is active.

import * as sidebarWizard from "../../sidebar-wizard.js?v=3112";
import * as inlineQuestion from "../../inline-question.js?v=3112";
import { bindWizardKeyboard, unbindWizardKeyboard } from "../_analyse-common.js?v=3112";

export function rebindWizardKeyboard(aside, sessionId) {
  if (!aside) return;
  if (sidebarWizard.isActive(sessionId)) {
    bindWizardKeyboard(aside, {
      handler: "wizard-answer",
      onExit: () => {
        unbindWizardKeyboard();
        sidebarWizard.exit(sessionId);
      },
      onCustomSubmit: (value) => {
        sidebarWizard.answer(sessionId, "other", value);
      },
      onMultiSubmit: (selectedValues) => {
        sidebarWizard.answer(sessionId, selectedValues);
      },
    });
    return;
  }
  if (inlineQuestion.isActive(sessionId)) {
    // chatSuggestions — the composer is open: the keys are the user's, no
    // shortcut nor Esc, no focus taken. Only the dropzone's file input is wired.
    const suggestion = inlineQuestion.isSuggestion(sessionId);
    if (suggestion) unbindWizardKeyboard();
    else
      bindWizardKeyboard(aside, {
        handler: "inline-question",
        onExit: () => {
          unbindWizardKeyboard();
          inlineQuestion.skip(sessionId);
        },
        onCustomSubmit: (value) => {
          inlineQuestion.submitCustom(sessionId, value);
        },
        onMultiSubmit: (selectedValues) => {
          inlineQuestion.submitMulti(sessionId, selectedValues);
        },
        // Stepper mode — ±/arrows adjust a row's count; Enter generates.
        onStep: (value, delta) => {
          inlineQuestion.stepBump(sessionId, value, delta);
        },
        onGenerate: () => {
          inlineQuestion.stepSubmit(sessionId);
        },
      });
    // File dropzone variant — bind `change` on the hidden <input type=file>
    // so picking a file submits via the dedicated submitFile path.
    const fileInput = aside.querySelector("[data-inline-question-custom-file]");
    if (fileInput) {
      fileInput.addEventListener("change", (event) => {
        const files = [...(event.target.files || [])];
        if (files.length) inlineQuestion.submitFile(sessionId, fileInput.multiple ? files : files[0]);
      });
    }
    if (suggestion) return;
    // When the question has only a free-text input (no `items`), focus
    // it on render so the user can type immediately without clicking.
    const customInput = aside.querySelector("[data-inline-question-custom]");
    const firstItem = aside.querySelector("[data-inline-question]");
    // Same when the free-text row leads (customFirst): it is the main way in.
    if (customInput && (!firstItem || customInput.closest("[data-custom-first]"))) {
      Promise.resolve().then(() => customInput.focus());
    }
    return;
  }
  unbindWizardKeyboard();
}
