// 브라우저 launch 폴백 헬퍼
// - 시스템 Edge → 시스템 Chrome → 번들 Chromium 순서로 시도
// - 백신/샌드박스가 번들 chromium.exe만 골라서 차단하는 케이스 회피
// - 시스템 Edge는 Windows 10+ 기본 탑재라 거의 모든 환경에서 통과 기대
// - 마지막 폴백 Chromium까지 실패하면 사유 누적해서 throw

const CHANNELS = [
  { channel: 'msedge',   label: 'Microsoft Edge (시스템 설치)' },
  { channel: 'chrome',   label: 'Google Chrome (시스템 설치)' },
  { channel: null,       label: '번들 Chromium (Playwright 기본)' },
];

export async function launchBrowser(pw, options = {}) {
  const attempts = [];
  for (const { channel, label } of CHANNELS) {
    try {
      const opts = { ...options };
      if (channel) opts.channel = channel;
      const browser = await pw.chromium.launch(opts);
      if (process.env.WATER_MCP_VERBOSE) {
        console.error(`[browser-launcher] 사용 채널: ${label}`);
      }
      browser.__launchChannel = channel || 'chromium';
      browser.__launchLabel = label;
      return browser;
    } catch (e) {
      attempts.push({ channel, label, error: short(e.message) });
    }
  }
  const summary = attempts.map(a => `  - ${a.label}: ${a.error}`).join('\n');
  const err = new Error(
    `브라우저 실행 실패. 시도한 채널 모두 실패:\n${summary}\n` +
    `해결책: (1) Edge/Chrome 시스템 설치 확인, (2) \`npx playwright install chromium\` 재실행, (3) 백신에서 chromium 폴더 예외 등록.`
  );
  err.attempts = attempts;
  throw err;
}

function short(msg) {
  if (!msg) return '(no message)';
  const firstLine = msg.split('\n')[0];
  return firstLine.length > 180 ? firstLine.slice(0, 180) + '…' : firstLine;
}

// playwright 모듈 import + 친절한 에러
export async function importPlaywright() {
  try {
    return await import('playwright');
  } catch (e) {
    const err = new Error(
      'playwright 모듈이 설치되어 있지 않습니다. `npm install` 후 `npx playwright install chromium` 실행하세요.'
    );
    err.code = 'PLAYWRIGHT_NOT_INSTALLED';
    throw err;
  }
}
