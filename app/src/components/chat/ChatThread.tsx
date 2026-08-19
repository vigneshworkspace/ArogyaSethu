// The scrolling chat transcript — the SINGLE implementation, shared by the Care
// Assistant (medchat) and symptom triage. Owns exactly three things: the list,
// auto-scroll to the newest turn, and the "assistant is answering" bubble.
//
// Everything a screen adds around the conversation (triage's urgency card,
// attachment chips, network banner, medchat's suggestion pills and safety note)
// goes through `header` / `footer` — composition, never a forked thread.
//
// FROSTED CARE: no colours, radii or shadows live here. Bubbles come from
// <ChatBubble>, the typing bubble from <AiBubble>, and the only local styles are
// layout (padding/gap) built from `sizes`/`space` tokens.
import React, { useCallback, useRef } from 'react';
import {
  ActivityIndicator,
  FlatList,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { AiBubble, AssistantBubble } from '@/components/frosted';
import { colors, sizes } from '@/theme/tokens';

import { ChatBubble, type ChatRole } from './ChatBubble';

/** One turn in the transcript. `badge` marks a canned/stub answer (§17.4). */
export interface ChatTurn {
  role: ChatRole;
  text: string;
  badge?: React.ReactNode;
}

export interface ChatThreadProps {
  turns: ChatTurn[];
  /**
   * Live assistant reply. `null` = idle; `''` = connected, nothing streamed yet
   * (spinner); any text = the reply so far. The screen owns this state because
   * only the screen knows which transport is streaming.
   */
  streaming?: string | null;
  /** Above the first turn — a <Greeting>, an identity row, an intro note. */
  header?: React.ReactNode;
  /** Below the last turn — result cards, suggestions, disclaimers, errors. */
  footer?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  contentContainerStyle?: StyleProp<ViewStyle>;
}

export function ChatThread({
  turns,
  streaming = null,
  header,
  footer,
  style,
  contentContainerStyle,
}: ChatThreadProps) {
  const listRef = useRef<FlatList<ChatTurn>>(null);

  // requestAnimationFrame: scrollToEnd before layout settles is a no-op on both
  // platforms, so the newest bubble would sit just below the fold.
  const scrollToEnd = useCallback(() => {
    requestAnimationFrame(() => listRef.current?.scrollToEnd({ animated: true }));
  }, []);

  return (
    <FlatList
      ref={listRef}
      style={[styles.list, style]}
      contentContainerStyle={[styles.content, contentContainerStyle]}
      data={turns}
      keyExtractor={(_, i) => String(i)}
      onContentSizeChange={scrollToEnd}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      ListHeaderComponent={header ? <View style={styles.header}>{header}</View> : null}
      renderItem={({ item }) => (
        <ChatBubble role={item.role} text={item.text} badge={item.badge} />
      )}
      ListFooterComponent={
        <View style={styles.footer}>
          {streaming !== null ? (
            <AssistantBubble>
              <AiBubble>
                {streaming === '' ? (
                  <ActivityIndicator
                    testID="typing-indicator"
                    size="small"
                    color={colors.muted}
                  />
                ) : (
                  streaming
                )}
              </AiBubble>
            </AssistantBubble>
          ) : null}
          {footer}
        </View>
      }
    />
  );
}

const styles = StyleSheet.create({
  list: { flex: 1 },
  content: { paddingHorizontal: sizes.screenHPad, paddingTop: 6, paddingBottom: 12, gap: 14 },
  header: { paddingTop: 4 },
  footer: { gap: 14, paddingTop: 14 },
});
