// 환경 진단 명령 — `npm run doctor`
// 1. Node 버전 / 환경변수 / 카탈로그 무결성
// 2. Playwright 모듈 설치 여부
// 3. 시스템 Edge / Chrome / 번들 Chromium 실제 launch 테스트
// 4. .env 키 보유 현황
// 5. .cache/session.json 상태
// 결과를 사람이 읽기 좋은 ✅/❌ 리포트로 출력

import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { loadSession } from './auth-session.mjs';

const ROOT = fileURLToPath(new URL('../', import.meta.url));

function mark(ok) { return ok ? '✅' : '❌'; }
function warn() { return '⚠️ '; }

console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
console.log('  water-api-mcp 환경 진단 (npm run doctor)');
console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

// 1) Node 버전
const major = parseInt(process.versions.node.split('.')[0], 10);
console.log(`${mark(major >= 22)} Node.js ${process.versions.node} (필요: 22+)`);

// 2) 운영체제 / 플랫폼
console.log(`   플랫폼: ${process.platform} ${process.arch}`);

// 3) .env API 키
const keys = ['DATA_GO_KR_API_KEY', 'SAFETYDATA_API_KEY', 'GIMS_API_KEY', 'SAFEMAP_API_KEY'];
console.log('\n[API 키]');
for (const k of keys) {
  const v = process.env[k];
  if (v) console.log(`${mark(true)} ${k}: ${v.slice(0, 8)}…${v.slice(-4)}`);
  else console.log(`${mark(false)} ${k}: 미설정 ${k === 'DATA_GO_KR_API_KEY' ? '(필수)' : '(선택)'}`);
}

// 4) 카탈로그 무결성
console.log('\n[카탈로그]');
try {
  const cat = JSON.parse(await readFile(ROOT + '_workspace/v1-catalog.json', 'utf-8'));
  console.log(`${mark(true)} v1-catalog.json 로드 — total ${cat.stats?.total ?? '?'}건, callable ${cat.stats?.callable ?? '?'}`);
} catch (e) {
  console.log(`${mark(false)} v1-catalog.json 로드 실패: ${e.message}`);
}

// 5) Playwright 모듈
console.log('\n[브라우저 자동화]');
let pw;
try {
  pw = await import('playwright');
  console.log(`${mark(true)} playwright 모듈 로드`);
} catch (e) {
  console.log(`${mark(false)} playwright 모듈 미설치 — \`npm install\` 실행`);
}

// 6) 브라우저 launch 실제 시도 (각 채널)
if (pw) {
  const channels = [
    { name: 'msedge', label: 'Microsoft Edge (시스템)' },
    { name: 'chrome', label: 'Google Chrome (시스템)' },
    { name: null,     label: '번들 Chromium' },
  ];
  let anyOk = false;
  for (const { name, label } of channels) {
    try {
      const opts = { headless: true };
      if (name) opts.channel = name;
      const b = await pw.chromium.launch(opts);
      await b.close();
      console.log(`${mark(true)} ${label} 실행 가능`);
      anyOk = true;
    } catch (e) {
      const first = (e.message || '').split('\n')[0].slice(0, 120);
      console.log(`${mark(false)} ${label} 실행 실패: ${first}`);
    }
  }
  if (!anyOk) {
    console.log(`\n${warn()}모든 브라우저 채널 실패 — 자동 신청 사용 불가. 다음 중 하나 시도:`);
    console.log('   - npx playwright install chromium  (번들 Chromium 재설치)');
    console.log('   - Microsoft Edge 또는 Google Chrome 설치 확인');
    console.log('   - 백신 예외에 chromium 폴더 등록');
    console.log('   - 또는 자동 신청 포기, 데이터셋 페이지에서 직접 신청 (water_query 응답의 apply_url 사용)');
  }
}

// 7) 로그인 세션 상태
console.log('\n[로그인 세션]');
const sess = await loadSession();
if (!sess) {
  console.log(`${warn()}세션 없음 — \`npm run login\` 또는 첫 water_query 호출 시 자동 로그인`);
} else if (sess.expired) {
  const age = Math.round((Date.now() - sess.saved_at) / 60_000);
  console.log(`${warn()}세션 만료 (${age}분 전) — 다음 호출 시 재로그인 필요`);
} else {
  const age = Math.round((Date.now() - sess.saved_at) / 60_000);
  console.log(`${mark(true)} 세션 유효 (${age}분 전 저장) — JSESSIONID: ${sess.cookies?.JSESSIONID?.slice(0, 16)}…`);
}

// 8) 신청 완료 캐시
console.log('\n[활용신청 캐시 (.cache/applied.json)]');
try {
  const a = JSON.parse(await readFile(ROOT + '.cache/applied.json', 'utf-8'));
  console.log(`${mark(true)} ${Object.keys(a.ids || {}).length}건 신청 완료 기록 보유`);
} catch {
  console.log(`${warn()}applied.json 없음 — 아직 자동 신청한 데이터셋 없음 (정상)`);
}

console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
console.log('진단 완료. ❌가 있으면 위 안내대로 해결하세요.');
console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
