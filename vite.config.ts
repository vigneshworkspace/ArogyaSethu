import path from 'path';
import { defineConfig, loadEnv } from 'vite';

export default defineConfig(({ mode }) => {
    const env = loadEnv(mode, '.', '');
    return {
      define: {
        'process.env.API_KEY': JSON.stringify(env.GEMINI_API_KEY),
        'process.env.GEMINI_API_KEY': JSON.stringify(env.GEMINI_API_KEY)
      },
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
              if (id.includes('@google/genai')) return 'genai';
              if (id.includes('react')) return 'react';
              return 'vendor';
            },
          },
        },
      }
    };
});
