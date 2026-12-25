export default {
  testMatch: "**/*.spec.ts",
  timeout: 45000,
  use: {
    baseURL: "http://127.0.0.1:4173",
    channel: process.env.CI ? "chromium" : "msedge",
  },
  webServer: { command: "npm run preview -- --host 127.0.0.1", port: 4173 },
};
