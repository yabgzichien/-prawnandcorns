import config from "./playwright.config";

export default {
  ...config,
  use: {
    ...config.use,
    launchOptions: { executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe" },
  },
  webServer: {
    command: "npm run start -- -p 3459 -H 127.0.0.1",
    url: "http://127.0.0.1:3459",
    reuseExistingServer: false,
    timeout: 60_000,
  },
};

