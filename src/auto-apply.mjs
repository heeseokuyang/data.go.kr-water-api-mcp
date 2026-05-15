// 활용신청 자동화 (Playwright 기반)
// - 검증된 흐름: 데이터 페이지 → uddi 추출 → 양식 페이지 → 채움 → fn_save() → selectAcountList.do
// - Node fetch POST는 서버가 정식 양식 제출로 인정 안 함 (Spring/JSP 동적 검증). Playwright만 100% 동작.
// - headless 모드 (사용자 화면에 창 안 뜸. 백그라운드)
// - 브라우저 launch 실패 시 (백신 등) → apply_url 반환하여 사용자가 수동 신청 가능

import { loadSession } from './auth-session.mjs';
import { importPlaywright, launchBrowser } from './browser-launcher.mjs';

const PAGE_URL = (id) => `https://www.data.go.kr/data/${id}/openapi.do`;
const APPLY_URL = (uddi) => `https://www.data.go.kr/iim/api/selectDevAcountRequestForm.do?publicDataDetailPk=${uddi}`;
const DEFAULT_PURPS = '물 시설 도메인 공공데이터 통합 분석 및 MCP 서버 활용';

// 사용자에게 보여줄 수동 신청 가이드 (모든 실패 응답에 동일 형식으로 포함)
function manualApplyHint(dataset_id) {
  return {
    apply_url: PAGE_URL(dataset_id),
    manual_apply_steps: [
      '1) 위 apply_url 클릭 → 데이터셋 페이지 오픈',
      '2) 우측 "활용신청" 버튼 클릭',
      '3) 활용목적 입력 + 라이센스 동의 체크',
      '4) "신청" 버튼 클릭 → 자동 승인',
      '5) 1~5분 후 (가끔 30분~수시간) 다시 water_query 호출하면 데이터 옴',
    ],
  };
}

// 세션 쿠키 → Playwright addCookies 형식 변환
function toPlaywrightCookies(cookieMap) {
  return Object.entries(cookieMap || {}).map(([name, value]) => ({
    name, value,
    domain: '.data.go.kr',
    path: '/',
    httpOnly: false,
    secure: false,
    sameSite: 'Lax',
  }));
}

// 자동 신청 — 일시적 네트워크/타이밍 에러는 1회 재시도
export async function autoApply(dataset_id, options = {}) {
  let lastResult;
  for (let attempt = 1; attempt <= 2; attempt++) {
    lastResult = await autoApplyOnce(dataset_id, options);
    if (lastResult.ok) return lastResult;
    // 재시도 가치 있는 일시적 에러인가?
    const isTransient = lastResult.error === 'apply_exception' &&
      /ECONNRESET|CONNECTION_RESET|ETIMEDOUT|ENETUNREACH|NetworkError|TimeoutError/i.test(lastResult.message || '');
    if (!isTransient || attempt === 2) break;
    // 짧게 대기 후 재시도
    await new Promise(f => setTimeout(f, 3_000));
  }
  return { ...lastResult, retries: 2 - 1 };  // 재시도 1회 수행했음을 명시
}

async function autoApplyOnce(dataset_id, options = {}) {
  const session = await loadSession();
  if (!session) {
    return { ok: false, error: 'no_session',
      message: '로그인 세션 없음. `npm run login` 실행 또는 첫 water_query 호출 시 자동 로그인.',
      ...manualApplyHint(dataset_id) };
  }
  if (session.expired) {
    return { ok: false, error: 'session_expired',
      message: '세션 만료. 다시 로그인 필요.',
      ...manualApplyHint(dataset_id) };
  }

  let pw;
  try {
    pw = await importPlaywright();
  } catch (e) {
    return { ok: false, error: 'playwright_not_installed',
      message: e.message,
      ...manualApplyHint(dataset_id) };
  }

  // 시스템 Edge → 시스템 Chrome → 번들 Chromium 폴백
  let browser;
  try {
    browser = await launchBrowser(pw, { headless: true });
  } catch (e) {
    return {
      ok: false, error: 'browser_launch_failed',
      message: e.message,
      attempts: e.attempts,
      ...manualApplyHint(dataset_id),
    };
  }
  try {
    const ctx = await browser.newContext({
      userAgent: 'Mozilla/5.0 (compatible; water-api-mcp/0.2.0)',
    });
    await ctx.addCookies(toPlaywrightCookies(session.cookies));
    const page = await ctx.newPage();

    // ① 데이터 페이지에서 uddi 추출 (또는 옵션으로 받음)
    let uddi = options.uddi;
    if (!uddi) {
      const r = await page.goto(PAGE_URL(dataset_id), { waitUntil: 'domcontentloaded' });
      if (!r.ok()) return { ok: false, error: 'page_fetch_failed', status: r.status(), ...manualApplyHint(dataset_id) };
      uddi = await page.evaluate(() => document.querySelector('#publicDataDetailPk')?.value);
      if (!uddi || !uddi.startsWith('uddi:')) {
        return { ok: false, error: 'uddi_not_found',
          message: '데이터 페이지에서 uddi 추출 실패 (세션 만료 가능성).',
          ...manualApplyHint(dataset_id) };
      }
    }

    // ② 양식 페이지 이동
    const formRes = await page.goto(APPLY_URL(uddi), { waitUntil: 'domcontentloaded' });
    if (!formRes.ok()) return { ok: false, error: 'form_fetch_failed', status: formRes.status(), ...manualApplyHint(dataset_id) };

    // 세션 만료 감지 — 로그인 페이지로 리다이렉트됐는지
    if (/auth\.data\.go\.kr/.test(page.url())) {
      return { ok: false, error: 'session_expired',
        message: '서버에서 세션 만료 처리. 재로그인 필요.',
        ...manualApplyHint(dataset_id) };
    }

    // ③ 양식 채움
    await page.fill('#prcusePurps', options.purps || DEFAULT_PURPS);
    await page.check('#useScopeAgreAt');

    // ④ confirm 다이얼로그 자동 수락
    page.once('dialog', async (d) => { await d.accept(); });

    // ⑤ fn_save() 호출 → 신청 페이지로 리다이렉트 대기
    await page.evaluate(() => { if (typeof fn_save === 'function') fn_save(); });
    try {
      await page.waitForURL(/selectAcountList\.do/, { timeout: 30_000 });
    } catch {
      const finalUrl = page.url();
      return {
        ok: false, error: 'apply_timeout', uddi,
        final_url: finalUrl,
        message: '신청 페이지로 리다이렉트 안 됨. 이미 신청된 데이터이거나 양식 검증 실패.',
        ...manualApplyHint(dataset_id),
      };
    }

    return { ok: true, dataset_id, uddi, final_url: page.url(), launched_via: browser.__launchLabel };
  } catch (e) {
    return { ok: false, error: 'apply_exception', message: e.message, ...manualApplyHint(dataset_id) };
  } finally {
    try { await browser.close(); } catch {}
  }
}

// 자체 테스트
if (process.argv.includes('--apply')) {
  const id = process.argv[process.argv.indexOf('--apply') + 1];
  if (!id) { console.error('Usage: node src/auto-apply.mjs --apply <dataset_id>'); process.exit(1); }
  const r = await autoApply(id);
  console.log(JSON.stringify(r, null, 2));
}
