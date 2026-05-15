/**
 * 공공데이터포털 전체 데이터셋 다운로드 + 물 관련 로컬 필터링 (의존성 0)
 *
 * Stage 1: api.odcloud.kr/15077093/v1/dataset 를 cond 없이 페이지네이션으로 전부 받기
 * Stage 2: 로컬에서 물 관련 키워드 38개로 필터링
 *
 * 실행:
 *   1) .env 에 ODCLOUD_API_KEY=<재발급한 키> 추가
 *   2) node --env-file=.env _workspace/scripts/fetch-water-catalog.mjs
 *
 * 옵션 (환경변수):
 *   FORCE_REFETCH=1   Stage 1 캐시 무시하고 전체 다시 다운로드
 *
 * 출력 파일:
 *   _workspace/datago-catalog-all.json      전체 데이터셋 원본 (Stage 1, 캐시)
 *   _workspace/water-catalog-filtered.json  물 관련만 + _matched 메타 (Stage 2)
 *   _workspace/water-catalog-summary.md     분포 요약
 */

import {
  writeFileSync,
  readFileSync,
  existsSync,
  mkdirSync,
  statSync,
} from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';

const KEY = process.env.ODCLOUD_API_KEY;
if (!KEY) {
  console.error(
    '❌ .env 파일에 ODCLOUD_API_KEY=<재발급된 인증키> 를 추가하고\n' +
      '   node --env-file=.env _workspace/scripts/fetch-water-catalog.mjs 로 실행하세요.',
  );
  process.exit(1);
}

const BASE = 'https://api.odcloud.kr/api/15077093/v1';
const PER_PAGE = 100;
const PAGE_DELAY_MS = 80;
const RETRY_LIMIT = 3;
const SAFETY_MAX_PAGES = 5000;

const ALL_PATH = '_workspace/datago-catalog-all.json';
const FILTERED_PATH = '_workspace/water-catalog-filtered.json';
const SUMMARY_PATH = '_workspace/water-catalog-summary.md';

const KEYWORDS = [
  '상수도', '하수도', '수도사업', '수도관', '관로',
  '정수장', '정수', '하수처리', '취수', '폐수', '오수',
  '저수지', '댐', '하천', '용수', '지하수', '수자원', '다기능보',
  '빗물', '우수관', '정화조', '분뇨', '펌프장', '배수지',
  '수질', '비점오염',
  '측정망', '관측소',
  '재이용', '중수도', '해수담수화', '가압장',
  '홍수', '수문', '제방',
  '양수장', '방조제', '농업용수',
];

const MATCH_FIELDS = [
  'title', 'desc', 'keywords', 'category_nm', 'new_category_nm',
];

async function fetchPage(page, attempt = 1) {
  const url = new URL(`${BASE}/dataset`);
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
        console.warn(`  page ${page} HTTP ${res.status}, ${wait}ms 후 재시도`);
        await sleep(wait);
        return fetchPage(page, attempt + 1);
      }
      throw new Error(
        `HTTP ${res.status} p${page} :: ${body.slice(0, 200)}`,
      );
    }
    return res.json();
  } catch (e) {
    if (attempt < RETRY_LIMIT) {
      const wait = 500 * 2 ** attempt;
      console.warn(`  page ${page} 오류, ${wait}ms 후 재시도: ${e.message}`);
      await sleep(wait);
      return fetchPage(page, attempt + 1);
    }
    throw e;
  }
}

async function stage1DownloadAll() {
  if (!process.env.FORCE_REFETCH && existsSync(ALL_PATH)) {
    const stat = statSync(ALL_PATH);
    const ageH = (Date.now() - stat.mtimeMs) / 3_600_000;
    const cached = JSON.parse(readFileSync(ALL_PATH, 'utf8'));
    console.log(
      `📦 캐시 사용: ${ALL_PATH}  (${cached.length.toLocaleString()}건, ${ageH.toFixed(1)}시간 전)`,
    );
    console.log('   재다운로드하려면 FORCE_REFETCH=1 로 실행');
    return cached;
  }

  console.log('━'.repeat(60));
  console.log('Stage 1: 공공데이터포털 dataset 전체 다운로드');
  console.log('━'.repeat(60));

  const first = await fetchPage(1);
  const total = first.totalCount;
  const lastPage = Math.ceil(total / PER_PAGE);
  console.log(`📊 totalCount: ${total.toLocaleString()}건`);
  console.log(`📄 perPage=${PER_PAGE} → 총 ${lastPage}페이지 예상`);

  if (lastPage > SAFETY_MAX_PAGES) {
    console.error(
      `⚠️  ${lastPage}페이지는 안전장치(${SAFETY_MAX_PAGES})를 초과. 중단합니다.`,
    );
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
    if (pct >= lastPct + 5) {
      const elapsed = (Date.now() - t0) / 1000;
      const eta = (elapsed / p) * (lastPage - p);
      console.log(
        `  진행 ${pct}%  (${p}/${lastPage}p, 누적 ${all.length.toLocaleString()}건, ` +
          `경과 ${elapsed.toFixed(0)}s, 잔여 약 ${eta.toFixed(0)}s)`,
      );
      lastPct = pct;
    }
  }

  mkdirSync('_workspace', { recursive: true });
  writeFileSync(ALL_PATH, JSON.stringify(all, null, 2));
  console.log(`\n✅ Stage 1 저장: ${ALL_PATH} (${all.length.toLocaleString()}건)`);
  return all;
}

function stage2Filter(all) {
  console.log('\n' + '━'.repeat(60));
  console.log('Stage 2: 물 관련 키워드 로컬 필터링');
  console.log('━'.repeat(60));

  const matched = [];

  for (const row of all) {
    const hits = [];
    for (const field of MATCH_FIELDS) {
      const val = String(row[field] ?? '');
      if (!val) continue;
      for (const kw of KEYWORDS) {
        if (val.includes(kw)) hits.push(`${field}:${kw}`);
      }
    }
    if (hits.length) {
      matched.push({ ...row, _matched: hits });
    }
  }

  writeFileSync(FILTERED_PATH, JSON.stringify(matched, null, 2));
  console.log(
    `✅ 매칭: ${matched.length.toLocaleString()}건 → ${FILTERED_PATH}`,
  );
  return matched;
}

function bucket(rows, key) {
  const m = new Map();
  for (const r of rows) {
    const k = String(r[key] ?? '(unknown)');
    m.set(k, (m.get(k) ?? 0) + 1);
  }
  return [...m.entries()].sort((a, b) => b[1] - a[1]);
}

function summarize(matched, totalAll) {
  const byOrg = bucket(matched, 'org_nm');
  const byCategory = bucket(matched, 'new_category_nm');
  const byListType = bucket(matched, 'list_type');
  const byExt = bucket(matched, 'ext');

  const byKeyword = new Map();
  for (const r of matched) {
    const matches = r._matched ?? [];
    const kws = new Set(matches.map((m) => m.split(':')[1]));
    for (const k of kws) byKeyword.set(k, (byKeyword.get(k) ?? 0) + 1);
  }
  const byKeywordArr = [...byKeyword.entries()].sort((a, b) => b[1] - a[1]);
  for (const kw of KEYWORDS) {
    if (!byKeyword.has(kw)) byKeywordArr.push([kw, 0]);
  }

  console.log('\n=== Top 20 기관(org_nm) ===');
  console.table(byOrg.slice(0, 20));
  console.log('\n=== Top 20 분류(new_category_nm) ===');
  console.table(byCategory.slice(0, 20));
  console.log('\n=== 등록유형(list_type) ===');
  console.table(byListType.slice(0, 10));
  console.log('\n=== 키워드별 매칭 ===');
  console.table(byKeywordArr);

  const md = [
    '# 물 관련 공공데이터 카탈로그 — 1차 패스',
    '',
    `- 수집일: ${new Date().toISOString()}`,
    `- 출처: \`${BASE}/dataset\` (cond 없이 전체 다운로드 후 로컬 필터링)`,
    `- 전체 데이터셋: **${totalAll.toLocaleString()}건**`,
    `- 물 관련 매칭: **${matched.length.toLocaleString()}건** (${((matched.length / Math.max(totalAll, 1)) * 100).toFixed(2)}%)`,
    `- 키워드(${KEYWORDS.length}개): ${KEYWORDS.join(', ')}`,
    `- 매칭 필드: ${MATCH_FIELDS.join(', ')}`,
    '',
    '## 키워드별 매칭 건수',
    '',
    '| 키워드 | 건수 |',
    '|---|---:|',
    ...byKeywordArr.map(([k, v]) => `| ${k} | ${v} |`),
    '',
    '## 기관별 분포 (상위 30)',
    '',
    '| 기관 | 건수 |',
    '|---|---:|',
    ...byOrg.slice(0, 30).map(([k, v]) => `| ${k} | ${v} |`),
    '',
    '## 분류(new_category_nm) 분포 (상위 30)',
    '',
    '| 분류 | 건수 |',
    '|---|---:|',
    ...byCategory.slice(0, 30).map(([k, v]) => `| ${k} | ${v} |`),
    '',
    '## 등록유형(list_type)',
    '',
    '| 유형 | 건수 |',
    '|---|---:|',
    ...byListType.map(([k, v]) => `| ${k} | ${v} |`),
    '',
    '## 확장자(ext) — 파일 데이터 식별용',
    '',
    '| ext | 건수 |',
    '|---|---:|',
    ...byExt.map(([k, v]) => `| ${k} | ${v} |`),
    '',
  ].join('\n');

  writeFileSync(SUMMARY_PATH, md);
  console.log(`\n✅ 요약 저장: ${SUMMARY_PATH}`);
}

// ───── main ─────
const all = await stage1DownloadAll();
const matched = stage2Filter(all);
summarize(matched, all.length);
console.log('\n🎉 완료');
