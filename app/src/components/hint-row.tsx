// A label + hint pair — FROSTED CARE.
//
// 15px body over 13px meta on a hairline row. Separation comes from the hairline
// and space, never from a filled "code snippet" box.
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { space } from '@/theme/tokens';
import { BodyText, Hairline, Meta } from '@/components/frosted';

type HintRowProps = {
  title?: string;
  hint?: ReactNode;
};

export function HintRow({ title = 'Try editing', hint = 'app/index.tsx' }: HintRowProps) {
  return (
    <View>
      <View style={styles.stepRow}>
        <BodyText>{title}</BodyText>
        <Meta>{hint}</Meta>
      </View>
      <Hairline soft />
    </View>
  );
}

const styles = StyleSheet.create({
  stepRow: { gap: 4, paddingBottom: space.row },
});
