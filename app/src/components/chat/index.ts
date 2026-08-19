// The app's ONE chat UI. Both chat screens — app/(patient)/medchat.tsx (Care
// Assistant) and app/(patient)/triage.tsx (symptom triage) — are thin consumers
// of these three pieces:
//
//   <ChatThread>   scrolling transcript + auto-scroll + typing indicator
//   <ChatBubble>   assistant / patient variants, with a badge slot for stubs
//   <ChatComposer> input + ink send button, disabled / busy states
//
// Screen-specific affordances (urgency card, attachment chips, consent modal,
// suggestion pills, error banners) compose AROUND ChatThread via its
// header/footer slots. Never fork the thread, and never add a second
// implementation of a bubble, composer or typing indicator.
export { ChatBubble, type ChatBubbleProps, type ChatRole } from './ChatBubble';
export { ChatComposer, type ChatComposerProps } from './ChatComposer';
export { ChatThread, type ChatThreadProps, type ChatTurn } from './ChatThread';
