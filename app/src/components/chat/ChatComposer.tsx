// The chat composer — the SINGLE implementation, shared by the Care Assistant
// and symptom triage. Floating glass with an ink send button, per the reference
// chat screen (design.md §6: the composer is the brightest layer on the canvas).
//
// FROSTED CARE: <Glass level="float"> + <Field> + colors.ink. The only local
// styles are layout; nothing here invents a colour, radius or shadow.
import React from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { Field, Glass } from '@/components/frosted';
import { colors, radius, sizes } from '@/theme/tokens';

export interface ChatComposerProps {
  value: string;
  onChangeText: (text: string) => void;
  onSend: () => void;
  placeholder?: string;
  /** Blocks input AND sending (a concluded session, a closed conversation). */
  disabled?: boolean;
  /** A turn is in flight: input stays readable, sending is blocked. */
  busy?: boolean;
  maxLength?: number;
  style?: StyleProp<ViewStyle>;
}

export function ChatComposer({
  value,
  onChangeText,
  onSend,
  placeholder,
  disabled = false,
  busy = false,
  maxLength,
  style,
}: ChatComposerProps) {
  const sendDisabled = !value.trim() || busy || disabled;

  return (
    <View style={[styles.wrap, style]}>
      <Glass level="float" radius={radius.glassSoft}>
        <View style={styles.row}>
          <Field
            style={styles.input}
            value={value}
            onChangeText={onChangeText}
            placeholder={placeholder}
            maxLength={maxLength}
            editable={!disabled && !busy}
            multiline
            onSubmitEditing={() => {
              if (!sendDisabled) onSend();
            }}
          />
          <Pressable
            testID="send-btn"
            accessibilityRole="button"
            accessibilityLabel="Send"
            accessibilityState={{ disabled: sendDisabled }}
            style={[styles.sendBtn, sendDisabled && styles.sendBtnDisabled]}
            disabled={sendDisabled}
            onPress={onSend}>
            <Svg
              width={18}
              height={18}
              viewBox="0 0 24 24"
              fill="none"
              stroke={sendDisabled ? colors.faint : '#fff'}
              strokeWidth={2.2}
              strokeLinecap="round"
              strokeLinejoin="round">
              <Path d="M5 12h13M12 5l7 7-7 7" />
            </Svg>
          </Pressable>
        </View>
      </Glass>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: sizes.screenHPad, paddingTop: 8 },
  row: { flexDirection: 'row', alignItems: 'flex-end', gap: 9, padding: 8 },
  input: {
    flex: 1,
    maxHeight: 120,
    // The glass panel already draws the rim and the wash, so the field inside
    // it is borderless and transparent — two rims would read as a box in a box.
    borderWidth: 0,
    backgroundColor: 'transparent',
    paddingHorizontal: 10,
    fontSize: 15,
  },
  sendBtn: {
    width: sizes.hit,
    height: sizes.hit,
    borderRadius: sizes.hit / 2,
    backgroundColor: colors.ink,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendBtnDisabled: { backgroundColor: 'rgba(255,255,255,0.45)' },
});
