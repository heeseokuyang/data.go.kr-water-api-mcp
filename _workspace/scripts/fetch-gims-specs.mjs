// GIMS (국가지하수정보센터) 외부 명세 5건 자동 수집
// K-water의 외부점프 5건 (15114448, 15114508, 15114509, 15114511, 15114516) 대응
// 각 데이터셋 = GIMS의 API 코드 1개 (APIR01/02/03/10/14)
// 페이지: POST https://www.gims.go.kr/opnDetail.do  body: ser=APIRxx
// 결과: _workspace/external-spec/<id>.json (v1+ 풀에 통합 가능한 형식)

import { writeFile, mkdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const OUT_DIR = fileURLToPath(new URL('../external-spec/', import.meta.url));
await mkdir(OUT_DIR, { recursive: true });

const FINAL = JSON.parse(await readFile(fileURLToPath(new URL('../water-core-final.json', import.meta.url)), 'utf-8'));
const itemById = new Map(FINAL.items.map(x => [x.id, x]));

// GIMS API 코드 ↔ data.go.kr ID 매핑 (페이지 텍스트로 검증 완료)
const MAPPING = [
  { id: '15114448', code: 'APIR03', service: '개발이용관정조회서비스' },
  { id: '15114508', code: 'APIR02', service: '조사시설조회서비스' },
  { id: '15114509', code: 'APIR10', service: '국가지하수측정자료조회서비스' },
  { id: '15114511', code: 'APIR14', service: '국가지하수측정자료조회서비스(시간자료)' },
  { id: '15114516', code: 'APIR01', service: '측정망제원조회서비스' },
];

function cleanText(s) {
  if (!s) return '';
  return s.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\s+/g, ' ').trim();
}

function extractTables(html) {
  return [...html.matchAll(/<table[^>]*>[\s\S]*?<\/table>/gi)].map(m => m[0]);
}
function captionOf(tableHtml) {
  const m = tableHtml.match(/<caption[^>]*>([\s\S]*?)<\/caption>/);
  return m ? cleanText(m[1]) : '';
}
function rowsOf(tableHtml) {
  const trs = [...tableHtml.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)].map(m => m[1]);
  return trs.map(trHtml => [...trHtml.matchAll(/<(?:td|th)[^>]*>([\s\S]*?)<\/(?:td|th)>/gi)].map(c => cleanText(c[1])));
}

// 첫 매칭 caption 테이블의 row 추출
function findFirst(tables, captionRe) {
  for (const t of tables) {
    if (captionRe.test(captionOf(t))) return t;
  }
  return null;
}

async function fetchSpec(code) {
  const form = new URLSearchParams();
  form.append('ser', code);
  const r = await fetch('https://www.gims.go.kr/opnDetail.do', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'Mozilla/5.0' },
    body: form.toString(),
  });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return await r.text();
}

function parsePage(html, mapping) {
  const tables = extractTables(html);
  // 첫 "상세주소" 테이블 (REST endpoint)
  const detailTable = findFirst(tables, /상세주소/);
  let endpoint = null;
  if (detailTable) {
    const rows = rowsOf(detailTable);
    // [["상세주소", "URL"]] 형태
    for (const r of rows) {
      const idx = r.findIndex(c => /^https?:/.test(c));
      if (idx >= 0) { endpoint = r[idx]; break; }
    }
  }

  // 첫 "요청변수 상세내용" 테이블
  const reqTable = findFirst(tables, /요청변수/);
  let parameters = [];
  if (reqTable) {
    const rows = rowsOf(reqTable);
    // 헤더 (항목명/필수여부/설명/유효값/샘플데이터)
    if (rows.length >= 2) {
      const header = rows[0];
      const iName = header.findIndex(c => c.includes('항목명') || c.toLowerCase().includes('parameter'));
      const iRequired = header.findIndex(c => c.includes('필수'));
      const iDesc = header.findIndex(c => c.includes('설명') || c.toLowerCase().includes('description'));
      const iValid = header.findIndex(c => c.includes('유효'));
      const iSample = header.findIndex(c => c.includes('샘플') || c.includes('예제'));
      parameters = rows.slice(1).filter(r => r.length >= 2).map(r => ({
        name: iName >= 0 ? r[iName] : r[0],
        required: iRequired >= 0 ? r[iRequired] : null,
        desc: iDesc >= 0 ? r[iDesc] : null,
        valid: iValid >= 0 ? r[iValid] : null,
        sample: iSample >= 0 ? r[iSample] : null,
      }));
    }
  }

  // 첫 "출력결과 상세내용" 테이블
  const respTable = findFirst(tables, /출력결과/);
  let response = [];
  if (respTable) {
    const rows = rowsOf(respTable);
    if (rows.length >= 2) {
      const header = rows[0];
      const iName = header.findIndex(c => c.includes('항목명'));
      const iDesc = header.findIndex(c => c.includes('설명'));
      const iSample = header.findIndex(c => c.includes('샘플'));
      response = rows.slice(1).filter(r => r.length >= 2).map(r => ({
        name: iName >= 0 ? r[iName] : r[0],
        desc: iDesc >= 0 ? r[iDesc] : null,
        sample: iSample >= 0 ? r[iSample] : null,
      }));
    }
  }

  return { endpoint, parameters, response };
}

// 실행
console.log(`GIMS 외부 명세 ${MAPPING.length}건 수집`);
for (const m of MAPPING) {
  try {
    const html = await fetchSpec(m.code);
    const parsed = parsePage(html, m);
    const fin = itemById.get(m.id);
    const spec = {
      id: m.id,
      title: fin?.title || m.service,
      org_nm: fin?.org_nm || '한국수자원공사',
      source: 'gims-external',
      external_portal: 'https://www.gims.go.kr',
      gims_api_code: m.code,
      data_go_kr_page: `https://www.data.go.kr/data/${m.id}/openapi.do`,
      endpoint: parsed.endpoint,
      operations: [{
        name: m.service,
        parameters: parsed.parameters,
        response: parsed.response,
      }],
    };
    await writeFile(OUT_DIR + m.id + '.json', JSON.stringify(spec, null, 2), 'utf-8');
    console.log(`  ✓ ${m.id} (${m.code}) ${m.service}`);
    console.log(`    endpoint: ${parsed.endpoint}`);
    console.log(`    params: ${parsed.parameters.length}개 / response: ${parsed.response.length}개`);
  } catch (e) {
    console.log(`  ✗ ${m.id}: ${e.message}`);
  }
}
console.log(`\nsaved → ${OUT_DIR}`);
