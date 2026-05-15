// 공공데이터포털 로그인 세션 관리
// - 사용자가 한 번 Playwright로 로그인 (CAPTCHA 1회) → JSESSIONID + clientid 쿠키 캐시
// - 캐시: .cache/session.json (gitignore)
// - 만료 감지 시 사용자에게 재로그인 안내

import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { existsSync } from 'node:fs';

const CACHE_DIR = fileURLToPath(new URL('../.cache/', import.meta.url));
const SESSION_PATH = CACHE_DIR + 'session.json';

// 세션 만료 추정 — JSESSIONID 자체는 만료시간 없지만 서버측 30~120분 무활동 timeout. 보수적 60분.
const SESSION_MAX_AGE_MS = 60 * 60 * 1000;

export async function loadSession() {
  if (!existsSync(SESSION_PATH)) return null;
  try {
    const raw = await readFile(SESSION_PATH, 'utf-8');
    const sess = JSON.parse(raw);
    const age = Date.now() - (sess.saved_at || 0);
    if (age > SESSION_MAX_AGE_MS) return { ...sess, expired: true };
    return sess;
  } catch {
    return null;
  }
}

export async function saveSession(cookies) {
  await mkdir(CACHE_DIR, { recursive: true });
  const sess = { cookies, saved_at: Date.now() };
  await writeFile(SESSION_PATH, JSON.stringify(sess, null, 2), 'utf-8');
  return sess;
}

// 쿠키 객체 → Cookie 헤더 문자열
export function buildCookieHeader(cookies) {
  if (!cookies) return '';
  if (typeof cookies === 'string') return cookies;
  // {JSESSIONID: 'xxx', clientid: 'yyy'} 형태
  return Object.entries(cookies).map(([k, v]) => `${k}=${v}`).join('; ');
}

// 로그인 — Playwright 브라우저 띄우고 사용자가 직접 로그인
// (CAPTCHA 때문에 자동화 불가능. 사용자 1회 개입)
export async function interactiveLogin() {
  const { importPlaywright, launchBrowser } = await import('./browser-launcher.mjs');
  const pw = await importPlaywright();
  // 시스템 Edge → 시스템 Chrome → 번들 Chromium 폴백
  const browser = await launchBrowser(pw, { headless: false });
  const context = await browser.newContext();
  const page = await context.newPage();
  console.error('[water-api-mcp] 로그인 페이지를 띄웠습니다. Chrome 창에서 ID/PW + CAPTCHA를 입력해주세요.');
  await page.goto('https://auth.data.go.kr/sso/common-login?client_id=hagwntursvc&redirect_url=https://www.data.go.kr/sso/profile.do');
  // 로그인 완료 = URL이 data.go.kr 도메인으로 리다이렉트
  await page.waitForURL(/data\.go\.kr/, { timeout: 5 * 60_000 });
  console.error('[water-api-mcp] 로그인 감지됨. 쿠키 추출 중...');
  // 활용신청 페이지 가서 세션 활성화 (JSESSIONID 발급)
  await page.goto('https://www.data.go.kr/index.do');
  await page.waitForLoadState('networkidle', { timeout: 30_000 });
  const rawCookies = await context.cookies('https://www.data.go.kr');
  const cookieMap = {};
  for (const c of rawCookies) cookieMap[c.name] = c.value;
  await browser.close();
  if (!cookieMap.JSESSIONID) throw new Error('JSESSIONID 쿠키를 받지 못했습니다. 로그인이 완료되지 않은 것 같습니다.');
  const sess = await saveSession(cookieMap);
  console.error('[water-api-mcp] 세션 저장 완료.');
  return sess;
}

// 자체 테스트
if (process.argv.includes('--login')) {
  await interactiveLogin();
  console.log('done.');
}
if (process.argv.includes('--check')) {
  const s = await loadSession();
  if (!s) console.log('no session');
  else if (s.expired) console.log('session expired:', new Date(s.saved_at).toLocaleString());
  else console.log('session OK:', Object.keys(s.cookies).join(', '));
}
