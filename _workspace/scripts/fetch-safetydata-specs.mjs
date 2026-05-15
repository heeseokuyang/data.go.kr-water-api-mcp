// safetydata.go.kr 행안부 외부 명세 23건 자동 수집
// 각 odcloud page-html에서 dataSn 추출 → safetydata.go.kr 의 명세 페이지 fetch + 파싱
// 결과: _workspace/external-spec/<id>.json

import { readFile, writeFile, mkdir, readdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const HTML_DIR = fileURLToPath(new URL('../page-html/', import.meta.url));
const META_DIR = fileURLToPath(new URL('../page-meta/', import.meta.url));
const OUT_DIR = fileURLToPath(new URL('../external-spec/', import.meta.url));
const FINAL = JSON.parse(await readFile(fileURLToPath(new URL('../water-core-final.json', import.meta.url)), 'utf-8'));
const itemById = new Map(FINAL.items.map(x => [x.id, x]));

await mkdir(OUT_DIR, { recursive: true });

function cleanText(s) {
  if (!s) return '';
  return s.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\s+/g, ' ').trim();
}

function rowsOfTable(tableHtml) {
  const trs = [...tableHtml.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)].map(m => m[1]);
  return trs.map(trHtml => [...trHtml.matchAll(/<(?:td|th)[^>]*>([\s\S]*?)<\/(?:td|th)>/gi)].map(c => cleanText(c[1])));
}

function findTablesByCaption(html, captionRe) {
  const tables = [...html.matchAll(/<table[^>]*>[\s\S]*?<\/table>/gi)].map(m => m[0]);
  return tables.filter(t => {
    const cap = t.match(/<caption[^>]*>([\s\S]*?)<\/caption>/);
    return cap && captionRe.test(cleanText(cap[1]));
  });
}

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/148.0.0.0 Safari/537.36';
const sleep = (ms) => new Promise(f => setTimeout(f, ms));

// Step 1: safetydata 23건 ID 식별 + page-html에서 dataSn 추출
const safetyIds = [];
const metaFiles = await readdir(META_DIR);
for (const f of metaFiles) {
  const m = JSON.parse(await readFile(META_DIR + f, 'utf-8'));
  if (m.type !== 'B_EXTERNAL' && m.type !== 'D_OPAQUE') continue;
  const html = await readFile(HTML_DIR + m.id + '.html', 'utf-8');
  if (!/safetydata\.go\.kr/.test(html)) continue;
  // dataSn 추출
  const dataSnMatch = html.match(/safetydata\.go\.kr\/disaster-data\/view\?dataSn=(\d+)/);
  const dataSn = dataSnMatch ? dataSnMatch[1] : null;
  safetyIds.push({ id: m.id, dataSn });
}

console.log(`safetydata 후보 ${safetyIds.length}건 식별`);
const withDataSn = safetyIds.filter(x => x.dataSn);
const withoutDataSn = safetyIds.filter(x => !x.dataSn);
console.log(`  dataSn 추출됨: ${withDataSn.length}건`);
console.log(`  dataSn 누락: ${withoutDataSn.length}건`);

// Step 2: 각 dataSn 의 두 ajax endpoint 호출
//   getApiView    → 메타 JSON (dataNm, intrfId, apiTypeCd 등)
//   apiDataTable  → 요청변수/출력결과 테이블 HTML
async function fetchAndParse(item) {
  // 1. 메타 JSON
  const rMeta = await fetch(`https://www.safetydata.go.kr/disaster-data/getApiView?dataSn=${item.dataSn}`, { headers: { 'User-Agent': UA } });
  if (!rMeta.ok) return { ok: false, status: rMeta.status };
  const meta = JSON.parse(await rMeta.text());

  // 2. 요청변수/출력결과 HTML
  const rTab = await fetch(`https://www.safetydata.go.kr/disaster-data/apiDataTable?dataSn=${item.dataSn}`, { headers: { 'User-Agent': UA } });
  if (!rTab.ok) return { ok: false, status: rTab.status };
  const html = await rTab.text();

  // endpoint URL 조합
  const endpoint = meta.intrfId ? `https://www.safetydata.go.kr/V2/api/${meta.intrfId}` : null;

  // 요청변수 테이블
  const reqTables = findTablesByCaption(html, /요청변수/);
  let parameters = [];
  if (reqTables.length > 0) {
    const rows = rowsOfTable(reqTables[0]);
    if (rows.length >= 2) {
      const header = rows[0];
      const iKo = header.findIndex(c => c.includes('국문'));
      const iEn = header.findIndex(c => c.includes('영문'));
      const iType = header.findIndex(c => c === '타입' || c.includes('타입'));
      const iSize = header.findIndex(c => c.includes('크기'));
      const iReq = header.findIndex(c => c.includes('구분'));
      const iDesc = header.findIndex(c => c.includes('설명'));
      parameters = rows.slice(1).filter(r => r.length >= 2).map(r => ({
        ko: iKo >= 0 ? r[iKo] : r[0],
        name: iEn >= 0 ? r[iEn] : r[1],
        type: iType >= 0 ? r[iType] : null,
        size: iSize >= 0 ? r[iSize] : null,
        required: iReq >= 0 ? (r[iReq] === 'Y' ? 'required' : 'optional') : null,
        desc: iDesc >= 0 ? r[iDesc] : null,
      }));
    }
  }

  // 출력결과 테이블
  const respTables = findTablesByCaption(html, /출력결과/);
  let response = [];
  if (respTables.length > 0) {
    const rows = rowsOfTable(respTables[0]);
    if (rows.length >= 2) {
      const header = rows[0];
      const iKo = header.findIndex(c => c.includes('국문'));
      const iEn = header.findIndex(c => c.includes('영문'));
      const iType = header.findIndex(c => c === '타입' || c.includes('타입'));
      const iSize = header.findIndex(c => c.includes('크기'));
      const iReq = header.findIndex(c => c.includes('구분'));
      const iDesc = header.findIndex(c => c.includes('설명'));
      response = rows.slice(1).filter(r => r.length >= 2).map(r => ({
        ko: iKo >= 0 ? r[iKo] : r[0],
        name: iEn >= 0 ? r[iEn] : r[1],
        type: iType >= 0 ? r[iType] : null,
        size: iSize >= 0 ? r[iSize] : null,
        required: iReq >= 0 ? (r[iReq] === 'Y' ? 'required' : 'optional') : null,
        desc: iDesc >= 0 ? r[iDesc] : null,
      }));
    }
  }

  return {
    ok: true,
    endpoint,
    parameters,
    response,
    datasetName: meta.dataNm,
    api_type: meta.apiTypeCd,
    data_format: meta.dataFrmtCd,
    interface_id: meta.intrfId,
    provider: meta.rootInstNm,
    department: meta.tkcgDeptNm,
    telephone: meta.tkcgDeptTelno,
    update_interval: meta.updtIntvCn,
    domain_tags: meta.clmtTyCd,
    html_size: html.length,
  };
}

let success = 0, paramTotal = 0, respTotal = 0;
for (const x of withDataSn) {
  try {
    const result = await fetchAndParse(x);
    if (!result.ok) {
      console.log(`  ✗ ${x.id} (dataSn=${x.dataSn}): HTTP ${result.status}`);
      continue;
    }
    const fin = itemById.get(x.id);
    const spec = {
      id: x.id,
      title: fin?.title,
      org_nm: fin?.org_nm || '행정안전부',
      source: 'safetydata-external',
      external_portal: 'https://www.safetydata.go.kr',
      data_sn: x.dataSn,
      dataset_name: result.datasetName,
      interface_id: result.interface_id,
      api_type: result.api_type,
      data_format: result.data_format,
      provider: result.provider,
      department: result.department,
      telephone: result.telephone,
      update_interval: result.update_interval,
      domain_tags: result.domain_tags,
      data_go_kr_page: `https://www.data.go.kr/data/${x.id}/openapi.do`,
      external_page: `https://www.safetydata.go.kr/disaster-data/view?dataSn=${x.dataSn}`,
      endpoint: result.endpoint,
      operations: [{
        name: result.datasetName || fin?.title,
        parameters: result.parameters,
        response: result.response,
      }],
    };
    await writeFile(OUT_DIR + x.id + '.json', JSON.stringify(spec, null, 2), 'utf-8');
    success++;
    paramTotal += result.parameters.length;
    respTotal += result.response.length;
    console.log(`  ✓ ${x.id} (dataSn=${x.dataSn}) params=${result.parameters.length} resp=${result.response.length}`);
    await sleep(100);
  } catch (e) {
    console.log(`  ✗ ${x.id}: ${e.message}`);
  }
}

if (withoutDataSn.length > 0) {
  console.log(`\n⚠ dataSn 미발견 ${withoutDataSn.length}건:`);
  for (const x of withoutDataSn) console.log(`  - ${x.id}`);
}

console.log(`\n완료: ${success}/${withDataSn.length}건 / 평균 파라미터 ${(paramTotal/success).toFixed(1)} / 평균 응답필드 ${(respTotal/success).toFixed(1)}`);
console.log(`saved → ${OUT_DIR}`);
