// Voice session hook (§10.2, T9): a small reducer state machine over the
// transport events, plus silence timers and idempotent result persistence.
// States: idle -> connecting -> listening <-> assistantSpeaking -> concluded
// | error(kind). A `result` message WINS over any later connection error (a
// natural teardown after conclusion is not an error).

import { useCallback, useEffect, useReducer, useRef } from 'react';
import { useAuth } from '@clerk/clerk-expo';

import { useDjangoApi } from '@/api/django';
import { ENV } from '@/config/env';
import type { TriageResult } from '@/triage/types';

import { connectVoice } from './client';
import type {
  VoiceConnection,
  VoiceErrorKind,
  VoiceProtocolMessage,
  VoiceTransportEvents,
} from './types';

export type VoicePhase =
  | 'idle'
  | 'connecting'
  | 'listening'
  | 'assistantSpeaking'
  | 'concluded'
  | 'error';

export type SaveState = 'idle' | 'saved' | 'unsaved';

export interface Bubble {
  role: 'patient' | 'assistant';
  text: string;
}

interface State {
  phase: VoicePhase;
  errorKind?: VoiceErrorKind;
  errorDetail?: string;
  transcript: Bubble[];
  result: TriageResult | null;
  stillThere: boolean;
  saveState: SaveState;
}

type Action =
  | { t: 'start' }
  | { t: 'idle' }
  | { t: 'connected' }
  | { t: 'speech'; s: 'user-talking' | 'assistant-speaking' | 'pause-detected' }
  | { t: 'protocol'; msg: VoiceProtocolMessage }
  | { t: 'error'; kind: VoiceErrorKind; detail?: string }
  | { t: 'stillThere' }
  | { t: 'timeout' }
  | { t: 'save'; s: SaveState };

const INITIAL: State = {
  phase: 'idle',
  transcript: [],
  result: null,
  stillThere: false,
  saveState: 'idle',
};

function reducer(state: State, action: Action): State {
  switch (action.t) {
    case 'start':
      return { ...INITIAL, phase: 'connecting' };
    case 'idle':
      return { ...INITIAL };
    case 'connected':
      return state.phase === 'connecting' ? { ...state, phase: 'listening' } : state;
    case 'speech': {
      if (state.phase === 'concluded' || state.phase === 'error') return state;
      const phase: VoicePhase =
        action.s === 'assistant-speaking' ? 'assistantSpeaking' : 'listening';
      return { ...state, phase, stillThere: false };
    }
    case 'protocol': {
      if (action.msg.type === 'result') {
        // Conclusion wins over everything that follows.
        return {
          ...state,
          phase: 'concluded',
          result: action.msg.result,
          stillThere: false,
          saveState: 'idle',
        };
      }
      // transcript
      const bubble: Bubble = { role: action.msg.role, text: action.msg.text };
      let phase = state.phase;
      if (state.phase !== 'concluded' && state.phase !== 'error') {
        phase = action.msg.role === 'assistant' ? 'assistantSpeaking' : 'listening';
      }
      return {
        ...state,
        phase,
        stillThere: false,
        transcript: [...state.transcript, bubble],
      };
    }
    case 'error':
      // A result already concluded the session -> ignore late teardown errors.
      if (state.phase === 'concluded') return state;
      return { ...state, phase: 'error', errorKind: action.kind, errorDetail: action.detail };
    case 'stillThere':
      return state.phase === 'listening' ? { ...state, stillThere: true } : state;
    case 'timeout':
      if (state.phase === 'concluded' || state.phase === 'error') return state;
      return { ...state, phase: 'error', errorKind: 'timeout' };
    case 'save':
      return { ...state, saveState: action.s };
    default:
      return state;
  }
}

const SILENCE_HINT_MS = 30_000;
const SILENCE_END_MS = 60_000;

export function useVoiceSession() {
  const [state, dispatch] = useReducer(reducer, INITIAL);
  const { getToken } = ENV.DEMO_BYPASS
    ? { getToken: async (_opts?: { template?: string }): Promise<string | null> => null }
    : useAuth();
  const { postTriageSession } = useDjangoApi();

  const connRef = useRef<VoiceConnection | null>(null);
  const hintTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const endTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const phaseRef = useRef<VoicePhase>('idle');
  phaseRef.current = state.phase;
  // Ensures a duplicate `result` message triggers exactly one persist/transition.
  const concludedRef = useRef(false);

  const clearTimers = useCallback(() => {
    if (hintTimer.current) clearTimeout(hintTimer.current);
    if (endTimer.current) clearTimeout(endTimer.current);
    hintTimer.current = null;
    endTimer.current = null;
  }, []);

  const closeConn = useCallback(() => {
    try {
      connRef.current?.close();
    } catch {
      /* noop */
    }
    connRef.current = null;
  }, []);

  const armSilence = useCallback(() => {
    clearTimers();
    hintTimer.current = setTimeout(() => dispatch({ t: 'stillThere' }), SILENCE_HINT_MS);
    endTimer.current = setTimeout(() => {
      closeConn();
      dispatch({ t: 'timeout' });
    }, SILENCE_END_MS);
  }, [clearTimers, closeConn]);

  const persist = useCallback(
    async (result: TriageResult) => {
      try {
        await postTriageSession(result);
        dispatch({ t: 'save', s: 'saved' });
      } catch {
        dispatch({ t: 'save', s: 'unsaved' });
      }
    },
    [postTriageSession],
  );

  // Stable events object handed to connectVoice; its methods delegate through
  // refs so they always see the latest persist/armSilence closures without the
  // transport ever holding a stale reference.
  const onProtocolRef = useRef<(msg: VoiceProtocolMessage) => void>(() => {});
  const onSpeechRef = useRef<
    (s: 'user-talking' | 'assistant-speaking' | 'pause-detected') => void
  >(() => {});
  onProtocolRef.current = (msg) => {
    if (msg.type === 'result') {
      if (concludedRef.current) return; // duplicate result -> ignore
      concludedRef.current = true;
      dispatch({ t: 'protocol', msg });
      clearTimers();
      void persist(msg.result); // idempotent re-post; recovers a gateway 401
    } else {
      dispatch({ t: 'protocol', msg });
      armSilence();
    }
  };
  onSpeechRef.current = (s) => {
    dispatch({ t: 'speech', s });
    armSilence();
  };
  const eventsRef = useRef<VoiceTransportEvents>({
    onProtocol: (msg) => onProtocolRef.current(msg),
    onSpeechState: (s) => onSpeechRef.current(s),
    onConnectionState: (s) => {
      if (s === 'connected') dispatch({ t: 'connected' });
    },
    onError: (kind, detail) => dispatch({ t: 'error', kind, detail }),
  });

  const start = useCallback(async () => {
    if (phaseRef.current !== 'idle') return; // double-tap / already running guard
    concludedRef.current = false;
    dispatch({ t: 'start' });
    let token: string | null = null;
    try {
      token = await getToken({ template: 'backend' });
    } catch {
      token = null;
    }
    if (!token) {
      dispatch({ t: 'error', kind: 'connection-lost', detail: 'no-token' });
      return;
    }
    try {
      connRef.current = await connectVoice({
        gatewayUrl: ENV.GATEWAY_URL,
        token,
        events: eventsRef.current,
      });
      armSilence();
    } catch {
      // connectVoice already dispatched a typed onError before throwing.
      closeConn();
    }
  }, [getToken, armSilence, closeConn]);

  const end = useCallback(() => {
    clearTimers();
    closeConn();
    dispatch({ t: 'idle' });
  }, [clearTimers, closeConn]);

  const restart = useCallback(() => {
    clearTimers();
    closeConn();
    dispatch({ t: 'idle' });
    // start() guards on idle; dispatch is async so defer to next tick.
    setTimeout(() => void start(), 0);
  }, [clearTimers, closeConn, start]);

  const retrySave = useCallback(() => {
    if (state.result) void persist(state.result);
  }, [state.result, persist]);

  // Never leak a live mic: end on unmount.
  useEffect(() => {
    return () => {
      clearTimers();
      closeConn();
    };
  }, [clearTimers, closeConn]);

  return {
    state: state.phase,
    errorKind: state.errorKind,
    errorDetail: state.errorDetail,
    transcript: state.transcript,
    result: state.result,
    stillThere: state.stillThere,
    saveState: state.saveState,
    start,
    end,
    restart,
    retrySave,
  };
}
