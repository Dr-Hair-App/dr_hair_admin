import { existsSync } from 'node:fs';

export function resolveChromePath() {
  return [
    process.env.PLAYWRIGHT_CHROME_PATH,
    process.env.PLAYWRIGHT_CHROME_PATH,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
  ].find((path) => path && existsSync(path));
}
