// safemap.go.kr (생활안전지도) 외부 명세 3건 수집
// 행안부 생활안전지도 — 해안침수예상도(211), 하천범람지도(209), 해안제방시설(156)

import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const OUT_DIR = fileURLToPath(new URL('../external-spec/', import.meta.url));
const FINAL = JSON.parse(await readFile(fileURLToPath(new URL('../water-core-final.json', import.meta.url)), 'utf-8'));
const itemById = new Map(FINAL.items.map(x => [x.id, x]));
await mkdir(OUT_DIR, { recursive: true });

const MAPPING = [
  { id: '15101789', objtId: '211', title: '해안침수예상도' },
  { id: '15149612', objtId: '209', title: '하천범람지도' },
  { id: '15149623', objtId: '156', title: '해안제방시설' },
];

function clean(s) {
  if (!s) return '';
  return s.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\s+/g, ' ').trim();
}
function captionOf(t) { const m = t.match(/<caption[^>]*>([\s\S]*?)<\/caption>/); return m ? clean(m[1]) : ''; }
function rowsOf(t) {
  const trs = [...t.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)].map(m => m[1]);
  return trs.map(tr => [...tr.matchAll(/<(?:td|th)[^>]*>([\s\S]*?)<\/(?:td|th)>/gi)].map(c => clean(c[1])));
}
function findByCaption(html, re) {
  const tables = [...html.matchAll(/<table[^>]*>[\s\S]*?<\/table>/gi)].map(m => m[0]);
  return tables.filter(t => re.test(captionOf(t)));
}

const UA = 'Mozilla/5.0';
const sleep = ms => new Promise(f => setTimeout(f, ms));

for (const m of MAPPING) {
  try {
    const url = `https://www.safemap.go.kr/opna/data/dataViewRenew.do?objtId=${m.objtId}`;
    const r = await fetch(url, { headers: { 'User-Agent': UA } });
    if (!r.ok) { console.log(`✗ ${m.id}: HTTP ${r.status}`); continue; }
    const html = await r.text();

    // 1) endpoint
    const eps = [...new Set((html.match(/https?:\/\/[\w\-\.]*safemap\.go\.kr\/openapi[^\s"'<>]+/g) || []))];

    // 2) 요청변수표 (전체 — 페이지에 여러 API 종류 있을 수 있음)
    const reqTables = findByCaption(html, /요청변수표/);
    const respTables = findByCaption(html, /출력결과표/);
    const commonTables = findByCaption(html, /공통결과표/);

    function parseTable(tableHtml, captionText) {
      const rows = rowsOf(tableHtml);
      if (rows.length < 2) return { caption: captionText, rows: [] };
      const header = rows[0];
      const iKo = header.findIndex(c => c.includes('국문') || c === '항목명');
      const iEn = header.findIndex(c => c.includes('영문'));
      const iType = header.findIndex(c => c.includes('타입'));
      const iReq = header.findIndex(c => c.includes('구분'));
      const iSample = header.findIndex(c => c.includes('샘플'));
      const iDesc = header.findIndex(c => c.includes('설명'));
      return {
        caption: captionText,
        items: rows.slice(1).filter(r => r.length >= 1).map(r => ({
          ko: iKo >= 0 ? r[iKo] : r[0],
          name: iEn >= 0 ? r[iEn] : (header.length === 3 ? null : r[1]),
          type: iType >= 0 ? r[iType] : null,
          required: iReq >= 0 ? r[iReq] : null,
          sample: iSample >= 0 ? r[iSample] : null,
          desc: iDesc >= 0 ? r[iDesc] : null,
        })),
      };
    }

    const fin = itemById.get(m.id);
    const operations = [];
    // 요청변수표 + 출력결과표 페어링
    const reqs = reqTables.map(t => parseTable(t, captionOf(t)));
    const resps = respTables.map(t => parseTable(t, captionOf(t)));
    const commons = commonTables.map(t => parseTable(t, captionOf(t)));

    // 단일 operation에 모두 통합 (각 API 종류는 caption으로 구분)
    const spec = {
      id: m.id,
      title: fin?.title || m.title,
      org_nm: fin?.org_nm || '행정안전부',
      source: 'safemap-external',
      external_portal: 'https://www.safemap.go.kr',
      safemap_objt_id: m.objtId,
      data_go_kr_page: `https://www.data.go.kr/data/${m.id}/openapi.do`,
      external_page: url,
      endpoints: eps,
      operations: [{
        name: m.title,
        request_tables: reqs,
        response_tables: resps,
        common_tables: commons,
      }],
    };
    await writeFile(OUT_DIR + m.id + '.json', JSON.stringify(spec, null, 2), 'utf-8');
    const totalParams = reqs.reduce((s, t) => s + (t.items?.length || 0), 0);
    const totalResp = resps.reduce((s, t) => s + (t.items?.length || 0), 0);
    console.log(`✓ ${m.id} (objtId=${m.objtId}) ${m.title}`);
    console.log(`  endpoints: ${eps.length}개 / req tables: ${reqs.length} / resp tables: ${resps.length} / 총 params=${totalParams} resp=${totalResp}`);
    await sleep(100);
  } catch (e) {
    console.log(`✗ ${m.id}: ${e.message}`);
  }
}
console.log(`\nsaved → ${OUT_DIR}`);
