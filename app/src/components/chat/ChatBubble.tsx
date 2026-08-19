// One chat bubble — the SINGLE implementation for every chat surface in the app
// (Care Assistant + symptom triage). Before this, medchat and triage each owned
// a near-identical copy and they had already drifted (triage's assistant bubble
// had lost the orb).
//
// FROSTED CARE: nothing is styled here. <UserBubble> / <AssistantBubble> +
// <AiBubble> from @/components/frosted own the ink fill, the heavy glass, the
// tail corners and the 26px orb; this file only picks between them.
//
// `badge` is the honesty slot (§17.4): a canned / stubbed / offline answer
// passes <DemoBadge/> and it renders inside the assistant's stack, directly
// under the bubble that carries the claim. A real answer passes nothing, so the
// two can never be confused.
import React from 'react';

import { AiBubble, AssistantBubble, UserBubble } from '@/components/frosted';

export type ChatRole = 'patient' | 'assistant';

export interface ChatBubbleProps {
  role: ChatRole;
  text: string;
  /** Rendered under an assistant bubble — e.g. <DemoBadge /> for a stub answer. */
  badge?: React.ReactNode;
}

export function ChatBubble({ role, text, badge }: ChatBubbleProps) {
  if (role === 'patient') return <UserBubble>{text}</UserBubble>;
  return (
    <AssistantBubble>
      <AiBubble>{text}</AiBubble>
      {badge}
    </AssistantBubble>
  );
}
