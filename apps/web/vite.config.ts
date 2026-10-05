import path from 'path';
import { defineConfig } from 'vite';

export default defineConfig(() => {
    return {
      resolve: {
        alias: {
          '@': path.resolve(__dirname, '.'),
        }
      },
      build: {
        // Split heavy vendors into their own chunks so the app code stays
        // small and independently cacheable (was one 3.2 MB bundle).
        // Agora's RTC+RTM SDK is ~2.7 MB and irreducible without lazy-loading
        // the VideoCall route (left to the Agora owner). Other chunks are small.
        chunkSizeWarningLimit: 3000,
        rollupOptions: {
          output: {
            manualChunks(id) {
              if (!id.includes('node_modules')) return;
              if (id.includes('agora')) return 'agora';        // RTC + RTM
              if (id.includes('leaflet')) return 'leaflet';    // map (incl. react-leaflet)
              if (id.includes('three') || id.includes('@react-three')) return 'three'; // 3D pain locator
              if (id.includes('react')) return 'react';
              return 'vendor';
            },
          },
        },
      }
    };
});
