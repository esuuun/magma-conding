import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // Test-only values. No real credential is needed: MAGMA is replaced by a local fake.
    env: {
      MAGMA_APP_ID: 'test-app-id',
      MAGMA_SECRET_KEY: 'test-secret-key',
      TOKEN_ENC_KEY: '00'.repeat(32),
      JWT_SECRET: 'test-jwt-secret-for-vitest-only',
      SQLITE_PATH: ':memory:',
      DEMO_MANAGER_PASSWORD: 'test-password-123',
      PARTNER_DEMO_API_KEY: 'test-partner-api-key-0001',
      PARTNER_WEBHOOK_SECRET: 'test-webhook-secret-0001',
    },
    pool: 'forks',
  },
});
