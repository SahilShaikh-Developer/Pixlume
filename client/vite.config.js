import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

function blockMockImportsInProd(isProdBuild) {
  return {
    name: 'pixlume-block-mock-imports-in-prod',
    enforce: 'pre',
    resolveId(source) {
      if (isProdBuild && /(^|\/)mocks(\/|$)/.test(source)) {
        throw new Error(
          `SECURITY GUARD: Mock module "${source}" cannot be bundled in production builds.`
        );
      }
      return null;
    },
  };
}

export default defineConfig(({ mode, command }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const isProdBuild = command === 'build' && mode === 'production';

  if (isProdBuild && env.VITE_USE_MOCK_API === 'true') {
    throw new Error(
      'SECURITY GUARD: VITE_USE_MOCK_API cannot be enabled during production builds.'
    );
  }

  return {
    plugins: [react(), blockMockImportsInProd(isProdBuild)],
    server: {
      port: 5173,
      strictPort: true,
    },
    preview: {
      port: 4173,
      strictPort: true,
    },
    test: {
      environment: 'jsdom',
      globals: true,
      setupFiles: './src/tests/setup.js',
      env: {
        VITE_APP_ENV: 'development',
        VITE_USE_MOCK_API: 'true',
        VITE_API_BASE_URL: 'http://localhost:5000/api/v1',
        VITE_MAX_UPLOAD_SIZE_MB: '10',
        VITE_MAX_UPLOAD_MEGAPIXELS: '25',
      },
    },
  };
});
