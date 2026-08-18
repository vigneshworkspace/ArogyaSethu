// Video API client (job-4 §Task 7/14). Mints a fresh Agora RTC token for a
// channel via useDjangoApi().request (DEMO_BYPASS serves a stub from
// src/api/demoData.ts). A 503 (Agora env unset) / 403 (not a member) surface as
// typed ApiErrors the call screen can branch on.
import { useCallback } from 'react';

import { useDjangoApi } from './django';
import type { VideoTokenDto } from './types';

export function useVideoApi() {
  const { request } = useDjangoApi();

  const getToken = useCallback(
    (channelName: string) =>
      // Field name must be `channelName`: the backend serializer field is
      // `channel_name` and djangorestframework-camel-case does the mapping.
      // Sending `channel` gets a 400 with no useful detail.
      request<VideoTokenDto>('/api/video/token/', {
        method: 'POST',
        body: JSON.stringify({ channelName }),
      }),
    [request],
  );

  // `getVideoToken` is the job-4 spec name; kept as an alias for either caller.
  return { getToken, getVideoToken: getToken };
}
