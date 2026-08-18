// Releases the MedGemma llama context when the triage screen unmounts OR the app
// backgrounds (§9.3, Task 9). A backgrounded process holding a ~3 GB native
// allocation is the low-memory killer's first SIGKILL target; releasing on
// background trades a reload delay on return for the process surviving at all.
// ONNX sessions are small and stay resident; only the large LLM context is
// unloaded. Safe no-op in demo mode (nothing is loaded).

import { useEffect } from 'react';
import { AppState } from 'react-native';

import { modelManager } from './manager';

export function useMedGemmaLifecycle(): void {
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'background') void modelManager.unloadMedGemma();
    });
    return () => {
      sub.remove();
      void modelManager.unloadMedGemma();
    };
  }, []);
}
