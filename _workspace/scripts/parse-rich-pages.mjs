// A_RICH 120건의 HTML 페이지를 파싱해 호출 가능한 명세 JSON으로 변환
// 입력: _workspace/page-html/<id>.html  + _workspace/page-meta/<id>.json (type === A_RICH)
// 출력: _workspace/parsed-spec/<id>.json
//        _workspace/parsed-spec-summary.md
//
// 스키마 (swagger 보유 81건과 통합 사용 가능):
// {
//   id, title,
//   source: 'html-parsed',
//   endpoints: [...],
//   meta: { 분류체계, 제공기관, ... },
//   operations: [
//     { name, parameters: [{ko, name, size, required, sample, desc}], response: [...] }
//   ],
//   attachments: [...]
// }

import { readFile, writeFile, readdir, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const HTML_DIR = fileURLToPath(new URL('../page-html/', import.meta.url));
const META_DIR = fileURLToPath(new URL('../page-meta/', import.meta.url));
const OUT_DIR = fileURLToPath(new URL('../parsed-spec/', import.meta.url));
const SUMMARY = fileURLToPath(new URL('../parsed-spec-summary.md', import.meta.url));
const FINAL = fileURLToPath(new URL('../water-core-final.json', import.meta.url));

await mkdir(OUT_DIR, { recursive: true });
const final = JSON.parse(await readFile(FINAL, 'utf-8'));
const itemById = new Map(final.items.map(x => [x.id, x]));

function cleanText(s) {
  if (!s) return '';
  return s
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ').trim();
}

// 모든 <table>...</table> 추출 (비탐욕)
function extractTables(html) {
  const out = [];
  const re = /<table[^>]*>[\s\S]*?<\/table>/gi;
  let m;
  while ((m = re.exec(html)) !== null) out.push(m[0]);
  return out;
}

// table 의 caption text
function captionOf(tableHtml) {
  const m = tableHtml.match(/<caption[^>]*>([\s\S]*?)<\/caption>/i);
  return m ? cleanText(m[1]) : '';
}

// table 의 모든 tr (헤더 행 포함). tbody/thead 구분 없이 전체 tr 순차 추출.
function rowsOf(tableHtml) {
  const trs = [...tableHtml.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)].map(m => m[1]);
  return trs.map(trHtml => {
    const cells = [...trHtml.matchAll(/<(?:td|th)[^>]*>([\s\S]*?)<\/(?:td|th)>/gi)]
      .map(m => cleanText(m[1]));
    return cells;
  });
}

// row → {ko, name, size, required, sample, desc} 매핑 (헤더 기반)
function rowsToParams(rows) {
  if (rows.length < 2) return [];
  const header = rows[0].map(c => c.replace(/\s/g, ''));
  // 헤더 인덱스 찾기
  const idxKo = header.findIndex(h => h.includes('국문'));
  const idxEn = header.findIndex(h => h.includes('영문'));
  const idxSize = header.findIndex(h => h.includes('크기'));
  const idxReq = header.findIndex(h => h.includes('구분'));
  const idxSample = header.findIndex(h => h.includes('샘플'));
  const idxDesc = header.findIndex(h => h.includes('설명'));
  return rows.slice(1).filter(r => r.length >= 2).map(r => ({
    ko: idxKo >= 0 ? r[idxKo] : r[0],
    name: idxEn >= 0 ? r[idxEn] : r[1],
    size: idxSize >= 0 ? r[idxSize] : null,
    required: idxReq >= 0 ? (r[idxReq].includes('필수') ? 'required' : 'optional') : null,
    sample: idxSample >= 0 ? r[idxSample] : null,
    desc: idxDesc >= 0 ? r[idxDesc] : null,
  }));
}

// 페이지 메타 정보 표 (caption에 "오픈 API 정보" 포함, 첫 셀이 "분류체계")
function parseMetaTable(html) {
  const tables = extractTables(html);
  const metaTable = tables.find(t => {
    if (/오픈\s*API\s*정보/.test(captionOf(t))) return true;
    const rows = rowsOf(t);
    return rows.length > 0 && rows[0][0] === '분류체계';
  });
  if (!metaTable) return {};
  const rows = rowsOf(metaTable);
  const meta = {};
  // 메타 테이블은 colspan 구조 — 한 줄에 [라벨1, 값1, 라벨2, 값2]
  for (const r of rows) {
    for (let i = 0; i + 1 < r.length; i += 2) {
      const key = r[i];
      const val = r[i + 1];
      if (key && !meta[key]) meta[key] = val;
    }
  }
  return meta;
}

// "변수표" 찾기 — 첫 tr 헤더에 "항목명(국문)" 포함
function findVarTables(html) {
  const out = [];
  const tableRe = /<table[^>]*>[\s\S]*?<\/table>/gi;
  let m;
  while ((m = tableRe.exec(html)) !== null) {
    const t = m[0];
    const tablePos = m.index;
    const firstTr = t.match(/<tr[^>]*>[\s\S]*?<\/tr>/i);
    if (!firstTr) continue;
    const cells = [...firstTr[0].matchAll(/<(?:td|th)[^>]*>([\s\S]*?)<\/(?:td|th)>/gi)]
      .map(c => cleanText(c[1]));
    if (!cells.some(c => c.includes('항목명(국문)') || c.includes('항목명'))) continue;
    // 직전 800자에서 마지막 H4 찾기
    const before = html.slice(Math.max(0, tablePos - 800), tablePos);
    const h4s = [...before.matchAll(/<h4[^>]*>([\s\S]*?)<\/h4>/gi)].map(x => cleanText(x[1]));
    const lastH4 = h4s.length > 0 ? h4s[h4s.length - 1] : '';
    let kind = 'unknown';
    if (/요청변수|Request\s*Parameter/i.test(lastH4)) kind = 'request';
    else if (/출력결과|Response\s*Element/i.test(lastH4)) kind = 'response';
    out.push({ kind, position: tablePos, table: t });
  }
  return out;
}

// 페이지가 PC/모바일 2번 렌더링 — dedup
function dedup(varTables) {
  const seen = new Set();
  const out = [];
  for (const v of varTables) {
    const rows = rowsOf(v.table);
    const sig = rows.slice(0, 3).map(r => r.join('|')).join('||');  // 첫 3행 시그니처
    const key = v.kind + ':' + sig;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(v);
  }
  return out;
}

function parseOperations(html) {
  const varTables = dedup(findVarTables(html));
  const requests = varTables.filter(v => v.kind === 'request');
  const responses = varTables.filter(v => v.kind === 'response');

  // operation name: H4 중 reserved 키워드 제외
  const h4s = [...html.matchAll(/<h4[^>]*>([\s\S]*?)<\/h4>/gi)]
    .map(m => cleanText(m[1]))
    .filter(t => t && !/요청변수|출력결과|샘플|코드|에러|Request\s*Parameter|Response\s*Element/i.test(t));
  const opNames = [...new Set(h4s)];

  const operations = [];
  const opCount = Math.max(requests.length, responses.length, 1);
  for (let i = 0; i < opCount; i++) {
    operations.push({
      name: opNames[i] || `operation_${i + 1}`,
      parameters: requests[i] ? rowsToParams(rowsOf(requests[i].table)) : [],
      response: responses[i] ? rowsToParams(rowsOf(responses[i].table)) : [],
    });
  }
  return operations;
}

// endpoint URLs
function parseEndpoints(html) {
  const matches = html.match(/https?:\/\/apis?\.data\.go\.kr\/[\w\-\/\.]+/g) || [];
  const cleaned = matches.map(u => u.replace(/[\)\]]+$/, ''));
  return [...new Set(cleaned)];
}

// attachments (.hwp/.pdf/.docx/.xls/.zip)
function parseAttachments(html) {
  const matches = html.match(/href="([^"]+\.(?:hwp|pdf|docx|xls|xlsx|zip))"/gi) || [];
  const cleaned = matches.map(m => m.replace(/href="|"/g, ''));
  return [...new Set(cleaned)];
}

// ───── 실행 ─────
const metaFiles = await readdir(META_DIR);
let total = 0, ok = 0;
const failures = [];
const stats = { with_params: 0, with_response: 0, empty: 0, multi_op: 0 };

for (const f of metaFiles) {
  const meta = JSON.parse(await readFile(META_DIR + f, 'utf-8'));
  if (meta.type !== 'A_RICH') continue;
  total++;
  const id = meta.id;
  try {
    const html = await readFile(HTML_DIR + id + '.html', 'utf-8');
    const fin = itemById.get(id);
    const spec = {
      id,
      title: fin?.title || meta.title,
      org_nm: fin?.org_nm,
      list_type: fin?.list_type,
      page_url: `https://www.data.go.kr/data/${id}/openapi.do`,
      source: 'html-parsed',
      endpoints: parseEndpoints(html),
      meta: parseMetaTable(html),
      operations: parseOperations(html),
      attachments: parseAttachments(html),
    };
    await writeFile(OUT_DIR + id + '.json', JSON.stringify(spec, null, 2), 'utf-8');
    ok++;
    const paramCount = spec.operations.reduce((s, o) => s + o.parameters.length, 0);
    const respCount = spec.operations.reduce((s, o) => s + o.response.length, 0);
    if (paramCount > 0) stats.with_params++;
    if (respCount > 0) stats.with_response++;
    if (paramCount === 0 && respCount === 0) stats.empty++;
    if (spec.operations.length > 1) stats.multi_op++;
  } catch (e) {
    failures.push({ id, error: e.message });
  }
}

console.log(`A_RICH 파싱 완료: ${ok}/${total}`);
console.log(`  파라미터 추출: ${stats.with_params}`);
console.log(`  응답 추출: ${stats.with_response}`);
console.log(`  둘 다 비어있음: ${stats.empty}`);
console.log(`  operation 2개 이상: ${stats.multi_op}`);
if (failures.length) {
  console.log(`\n실패 ${failures.length}건:`);
  for (const f of failures.slice(0, 5)) console.log(`  - ${f.id}: ${f.error}`);
}

// 요약 md
const md = [];
md.push(`# A_RICH 120건 → swagger 호환 JSON 변환 결과`);
md.push(``);
md.push(`처리: ${ok}/${total}`);
md.push(`- 파라미터 추출됨: ${stats.with_params}`);
md.push(`- 응답 추출됨: ${stats.with_response}`);
md.push(`- 둘 다 비어있음: ${stats.empty}`);
md.push(`- operation 2개 이상: ${stats.multi_op}`);
md.push(``);
md.push(`## 통합 풀 (swagger 81 + parsed ${ok})`);
md.push(`- swagger 81건: \`_workspace/swagger/<id>.json\``);
md.push(`- parsed ${ok}건: \`_workspace/parsed-spec/<id>.json\``);
md.push(`- v1 MCP 풀: ${81 + ok}건`);
md.push(``);
md.push(`## 외부 점프 (보류, v2)`);
md.push(`- 96건: \`_workspace/page-html/<id>.html\` (외부 사이트 별도 명세 필요)`);

await writeFile(SUMMARY, md.join('\n'), 'utf-8');
console.log(`\nsaved: ${SUMMARY}`);
