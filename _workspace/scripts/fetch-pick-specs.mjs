// 최종 PICK 297건의 명세 자동 수집
// - swagger 보유 81건: https://infuser.odcloud.kr/api/portal-swagger/<id>  → _workspace/swagger/<id>.json
// - swagger 미보유 216건: https://www.data.go.kr/data/<id>/openapi.do (HTML) → _workspace/page-html/<id>.html
//   동시에 페이지에서 endpoint URL/외부 점프 도메인을 정규식으로 추출 → _workspace/page-meta/<id>.json
// - 마지막에 spec-collection-summary.md 생성
//
// throttle: 동시 5개, 50ms 간격

import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const FINAL = fileURLToPath(new URL('../water-core-final.json', import.meta.url));
const SW_DIR = fileURLToPath(new URL('../swagger/', import.meta.url));
const HTML_DIR = fileURLToPath(new URL('../page-html/', import.meta.url));
const META_DIR = fileURLToPath(new URL('../page-meta/', import.meta.url));
const SUMMARY = fileURLToPath(new URL('../spec-collection-summary.md', import.meta.url));

await mkdir(SW_DIR, { recursive: true });
await mkdir(HTML_DIR, { recursive: true });
await mkdir(META_DIR, { recursive: true });

const final = JSON.parse(await readFile(FINAL, 'utf-8'));
const picks = final.items.filter(x => x.final_judgment === 'PICK');
console.log(`총 PICK ${picks.length}건`);

const swaggerPicks = picks.filter(x => x.has_swagger && x.swagger_json_url);
const pagePicks = picks.filter(x => !x.has_swagger);
console.log(`  swagger 보유: ${swaggerPicks.length} / 미보유: ${pagePicks.length}`);

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/148.0.0.0 Safari/537.36';
const sleep = (ms) => new Promise(f => setTimeout(f, ms));

async function fetchText(url, ms = 25_000) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), ms);
  try {
    const r = await fetch(url, { signal: ctl.signal, headers: { 'User-Agent': UA, 'Accept': 'application/json,text/html,*/*' } });
    return { ok: r.ok, status: r.status, text: r.ok ? await r.text() : null };
  } catch (e) {
    return { ok: false, status: 0, text: null, error: e.message };
  } finally { clearTimeout(t); }
}

// ───── 동시 처리 (5개씩) ─────
async function runPool(items, worker, conc = 5) {
  let idx = 0;
  const results = new Array(items.length);
  async function next() {
    while (idx < items.length) {
      const i = idx++;
      results[i] = await worker(items[i], i);
      if (i % 20 === 0) console.log(`  진행: ${i+1}/${items.length}`);
      await sleep(50);
    }
  }
  await Promise.all(Array.from({ length: conc }, next));
  return results;
}

// ───── swagger 다운로드 ─────
console.log(`\n[1/2] swagger 다운로드 (${swaggerPicks.length}건)`);
const swResults = await runPool(swaggerPicks, async (it) => {
  const url = it.swagger_json_url;
  const r = await fetchText(url);
  if (!r.ok) return { id: it.id, ok: false, status: r.status };
  // JSON 검증
  try {
    const json = JSON.parse(r.text);
    await writeFile(SW_DIR + it.id + '.json', JSON.stringify(json, null, 2), 'utf-8');
    return { id: it.id, ok: true, size: r.text.length, paths: Object.keys(json.paths || {}).length };
  } catch (e) {
    return { id: it.id, ok: false, error: 'invalid_json' };
  }
}, 5);

const swOK = swResults.filter(x => x.ok).length;
console.log(`  swagger 완료: ${swOK}/${swaggerPicks.length}`);

// ───── 페이지 HTML 다운로드 + 메타 추출 ─────
console.log(`\n[2/2] 페이지 HTML 다운로드 + 메타 추출 (${pagePicks.length}건)`);

const EXTERNAL_PATTERNS = [
  { name: '재난안전데이터(safetydata)', re: /safetydata\.go\.kr/ },
  { name: '국가수자원관리시스템(WAMIS)', re: /wamis\.go\.kr/ },
  { name: '한강홍수통제소(HRFCO)', re: /hrfco\.go\.kr/ },
  { name: 'MyWater', re: /mywater\.kr/ },
  { name: '에어코리아', re: /airkorea\.or\.kr/ },
  { name: '기상자료개방포털', re: /data\.kma\.go\.kr/ },
  { name: '국립환경과학원 물환경정보(WEIS)', re: /water\.nier\.go\.kr/ },
];

function extractMeta(html, id, title) {
  // 1) endpoint URL (apis.data.go.kr 또는 api.data.go.kr)
  const endpoints = [...new Set((html.match(/https?:\/\/apis?\.data\.go\.kr\/[\w\-\/\.]+/g) || []))];
  // 2) 외부 점프 사이트
  const externals = EXTERNAL_PATTERNS.filter(p => p.re.test(html)).map(p => p.name);
  // 3) 요청변수/출력결과 caption 존재 여부 (멀티라인 안전)
  const hasReqTable = /<caption[^>]*>[\s\S]*?요청변수/i.test(html);
  const hasRespTable = /<caption[^>]*>[\s\S]*?출력결과/i.test(html);
  // 4) 상세기능 H4 제목들
  const ops = [];
  for (const m of html.matchAll(/<h4[^>]*>\s*([^<]+?)\s*<\/h4>/g)) {
    const t = m[1].replace(/\s+/g, ' ').trim();
    if (t && !/요청변수|출력결과|샘플|코드|에러/.test(t)) ops.push(t);
  }
  // 5) 활용가이드 파일 링크 (.hwp/.pdf/.docx/.xls)
  const fileLinks = [...new Set((html.match(/href="([^"]+\.(?:hwp|pdf|docx|xls|xlsx|zip))"/gi) || []).map(m => m.replace(/href="|"/g, '')))];
  // 6) 분류
  let type;
  if (hasReqTable && hasRespTable) type = 'A_RICH';
  else if (externals.length > 0) type = 'B_EXTERNAL';
  else if (endpoints.length > 0) type = 'C_ENDPOINT_ONLY';
  else type = 'D_OPAQUE';

  return {
    id, title, type,
    endpoints: endpoints.slice(0, 10),
    externals,
    has_request_table: hasReqTable,
    has_response_table: hasRespTable,
    operations: [...new Set(ops)].slice(0, 20),
    attachment_files: fileLinks.slice(0, 10),
  };
}

const pageResults = await runPool(pagePicks, async (it) => {
  const url = `https://www.data.go.kr/data/${it.id}/openapi.do`;
  const r = await fetchText(url);
  if (!r.ok) return { id: it.id, ok: false, status: r.status };
  // HTML 저장
  await writeFile(HTML_DIR + it.id + '.html', r.text, 'utf-8');
  // 메타 추출
  const meta = extractMeta(r.text, it.id, it.title);
  await writeFile(META_DIR + it.id + '.json', JSON.stringify(meta, null, 2), 'utf-8');
  return { id: it.id, ok: true, ...meta };
}, 5);

const pageOK = pageResults.filter(x => x.ok).length;
console.log(`  page 완료: ${pageOK}/${pagePicks.length}`);

// ───── 요약 ─────
const typeStats = {};
const externalStats = {};
for (const r of pageResults) {
  if (!r.ok) continue;
  typeStats[r.type] = (typeStats[r.type] || 0) + 1;
  for (const e of (r.externals || [])) externalStats[e] = (externalStats[e] || 0) + 1;
}

console.log(`\n타입 분포:`);
for (const [k, v] of Object.entries(typeStats)) console.log(`  ${k}: ${v}`);
console.log(`\n외부 점프 사이트 분포:`);
for (const [k, v] of Object.entries(externalStats).sort((a,b)=>b[1]-a[1])) console.log(`  ${k}: ${v}`);

// 요약 md
const md = [];
md.push(`# PICK 297건 명세 자동 수집 결과 (${new Date().toISOString().slice(0,10)})`);
md.push(``);
md.push(`## swagger 보유 (${swaggerPicks.length}건)`);
md.push(`- 완료: ${swOK}/${swaggerPicks.length}`);
md.push(`- 저장: \`_workspace/swagger/<id>.json\``);
md.push(``);
md.push(`## swagger 미보유 (${pagePicks.length}건)`);
md.push(`- 페이지 HTML 다운로드: ${pageOK}/${pagePicks.length}`);
md.push(`- 저장: \`_workspace/page-html/<id>.html\` + \`_workspace/page-meta/<id>.json\``);
md.push(``);
md.push(`### 자동 분류 결과`);
md.push(`| 타입 | 건수 | 의미 |`);
md.push(`|---|---:|---|`);
md.push(`| A_RICH | ${typeStats['A_RICH']||0} | 요청변수표·출력결과표 모두 있음 → 자동 파싱 가능 |`);
md.push(`| B_EXTERNAL | ${typeStats['B_EXTERNAL']||0} | 외부 사이트로 점프 안내 |`);
md.push(`| C_ENDPOINT_ONLY | ${typeStats['C_ENDPOINT_ONLY']||0} | endpoint만 있고 명세표 없음 (활용가이드 PDF 필요) |`);
md.push(`| D_OPAQUE | ${typeStats['D_OPAQUE']||0} | endpoint·외부링크·표 모두 없음 (수동 분석) |`);
md.push(``);
md.push(`### 외부 점프 사이트별`);
md.push(`| 사이트 | 건수 |`);
md.push(`|---|---:|`);
for (const [k, v] of Object.entries(externalStats).sort((a,b)=>b[1]-a[1])) md.push(`| ${k} | ${v} |`);
md.push(``);
md.push(`### A_RICH 항목 — 자동 파싱 후보`);
md.push(``);
md.push(`| id | 제목 | endpoint |`);
md.push(`|---|---|---|`);
for (const r of pageResults.filter(x => x.ok && x.type === 'A_RICH').slice(0, 50)) {
  md.push(`| ${r.id} | ${r.title} | ${(r.endpoints || [])[0] || '-'} |`);
}
md.push(``);
md.push(`### B_EXTERNAL 항목 — 외부 사이트별 처리 필요`);
md.push(``);
md.push(`| id | 제목 | 외부 사이트 |`);
md.push(`|---|---|---|`);
for (const r of pageResults.filter(x => x.ok && x.type === 'B_EXTERNAL').slice(0, 50)) {
  md.push(`| ${r.id} | ${r.title} | ${(r.externals || []).join(', ')} |`);
}

await writeFile(SUMMARY, md.join('\n'), 'utf-8');
console.log(`\nsaved summary: ${SUMMARY}`);
