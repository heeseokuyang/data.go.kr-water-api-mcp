/**
 * 공공데이터포털 표준데이터셋(12,341건 예상) 다운로드
 *
 * 실행:
 *   node --env-file=.env _workspace/scripts/fetch-standard.mjs
 *
 * 옵션:
 *   FORCE_REFETCH=1
 *
 * 출력:
 *   _workspace/datago-catalog-standard.json
 */

import { writeFileSync, readFileSync, existsSync, mkdirSync, statSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';

const KEY = process.env.ODCLOUD_API_KEY;
if (!KEY) {
  console.error('❌ .env 파일에 ODCLOUD_API_KEY 설정 필요');
  process.exit(1);
}

const BASE = 'https://api.odcloud.kr/api/15077093/v1';
const ENDPOINT = 'standard-data-list';
const PER_PAGE = 100;
const PAGE_DELAY_MS = 80;
const RETRY_LIMIT = 3;
const SAFETY_MAX_PAGES = 5000;
const OUT_PATH = '_workspace/datago-catalog-standard.json';

async function fetchPage(page, attempt = 1) {
  const url = new URL(`${BASE}/${ENDPOINT}`);
  url.searchParams.set('page', String(page));
  url.searchParams.set('perPage', String(PER_PAGE));
  url.searchParams.set('returnType', 'JSON');

  try {
    const res = await fetch(url, {
      headers: { Authorization: `Infuser ${KEY}` },
    });
    if (!res.ok) {
      const body = await res.text().catch(() => '');
      if ((res.status === 429 || res.status >= 500) && attempt < RETRY_LIMIT) {
        const wait = 500 * 2 ** attempt;
        console.warn(`  p${page} HTTP ${res.status}, ${wait}ms 후 재시도`);
        await sleep(wait);
        return fetchPage(page, attempt + 1);
      }
      throw new Error(`HTTP ${res.status} p${page} :: ${body.slice(0, 200)}`);
    }
    return res.json();
  } catch (e) {
    if (attempt < RETRY_LIMIT) {
      const wait = 500 * 2 ** attempt;
      console.warn(`  p${page} 오류 재시도: ${e.message}`);
      await sleep(wait);
      return fetchPage(page, attempt + 1);
    }
    throw e;
  }
}

if (!process.env.FORCE_REFETCH && existsSync(OUT_PATH)) {
  const stat = statSync(OUT_PATH);
  const ageH = (Date.now() - stat.mtimeMs) / 3_600_000;
  const cached = JSON.parse(readFileSync(OUT_PATH, 'utf8'));
  console.log(`📦 캐시 사용: ${OUT_PATH} (${cached.length.toLocaleString()}건, ${ageH.toFixed(1)}시간 전)`);
  console.log('   FORCE_REFETCH=1 로 재다운로드');
  process.exit(0);
}

console.log('━'.repeat(60));
console.log(`Stage: ${ENDPOINT} 전체 다운로드`);
console.log('━'.repeat(60));

const first = await fetchPage(1);
const total = first.totalCount;
const lastPage = Math.ceil(total / PER_PAGE);
console.log(`📊 totalCount: ${total.toLocaleString()}건`);
console.log(`📄 perPage=${PER_PAGE} → 총 ${lastPage}페이지 예상`);

if (lastPage > SAFETY_MAX_PAGES) {
  console.error(`⚠️  ${lastPage}p 안전장치 초과. 중단.`);
  process.exit(1);
}

const all = [...first.data];
let lastPct = 0;
const t0 = Date.now();

for (let p = 2; p <= lastPage; p++) {
  await sleep(PAGE_DELAY_MS);
  const r = await fetchPage(p);
  all.push(...r.data);
  const pct = Math.floor((p / lastPage) * 100);
  if (pct >= lastPct + 10) {
    const elapsed = (Date.now() - t0) / 1000;
    const eta = (elapsed / p) * (lastPage - p);
    console.log(`  진행 ${pct}%  (${p}/${lastPage}p, 누적 ${all.length.toLocaleString()}건, 경과 ${elapsed.toFixed(0)}s, 잔여 약 ${eta.toFixed(0)}s)`);
    lastPct = pct;
  }
}

mkdirSync('_workspace', { recursive: true });
writeFileSync(OUT_PATH, JSON.stringify(all, null, 2));

// 한 건 샘플로 응답 필드 점검
if (all.length > 0) {
  console.log('\n=== 첫 건 응답 필드 ===');
  console.log(Object.keys(all[0]).join(', '));
}

console.log(`\n✅ 저장: ${OUT_PATH} (${all.length.toLocaleString()}건)`);
