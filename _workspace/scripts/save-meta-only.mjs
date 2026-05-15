// HRFCO/WAMIS 4건 메타만 저장 (v2 보강 표시)
// 호출 명세(파라미터/응답)는 외부 사이트 활용가이드 PDF 필요 — v1에서는 메타만 노출

import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const OUT_DIR = fileURLToPath(new URL('../external-spec/', import.meta.url));
const FINAL = JSON.parse(await readFile(fileURLToPath(new URL('../water-core-final.json', import.meta.url)), 'utf-8'));
const itemById = new Map(FINAL.items.map(x => [x.id, x]));
await mkdir(OUT_DIR, { recursive: true });

const META_ONLY = [
  { id: '3040409',  external: 'https://www.hrfco.go.kr / http://www.wamis.go.kr', note: 'HRFCO openapiPage 카탈로그 안내. 진짜 명세는 활용가이드 PDF 신청 필요.' },
  { id: '15021448', external: 'http://www.wamis.go.kr', note: 'WAMIS 유역조사 사업 카탈로그. 명세는 별도 활용가이드 PDF.' },
  { id: '15021450', external: 'http://www.wamis.go.kr', note: 'WAMIS 유역조사 사업 카탈로그. 명세는 별도 활용가이드 PDF.' },
  { id: '15058026', external: 'http://www.wamis.go.kr', note: '경기도 정수장. WAMIS 연계.' },
  { id: '15114448', external: 'https://www.gims.go.kr', note: 'GIMS — WMS/WFS 지리정보 API 전용 (REST 없음). 지도 레이어용.' },
  { id: '15114508', external: 'https://www.gims.go.kr', note: 'GIMS — WMS/WFS 지리정보 API 전용 (REST 없음). 지도 레이어용.' },
];

for (const m of META_ONLY) {
  const fin = itemById.get(m.id);
  const spec = {
    id: m.id,
    title: fin?.title,
    org_nm: fin?.org_nm,
    source: 'meta-only',
    completion_status: 'metadata-only',
    note: m.note,
    external_portal: m.external,
    data_go_kr_page: `https://www.data.go.kr/data/${m.id}/openapi.do`,
    description: (fin?.description || '').slice(0, 300),
    matched_keywords: fin?.matched_keywords || [],
    view_cnt: fin?.view_cnt,
    endpoint: null,
    operations: [{
      name: fin?.title,
      parameters: [],
      response: [],
      pending: '활용가이드 PDF에서 추출 필요 — v2 보강 대상',
    }],
  };
  await writeFile(OUT_DIR + m.id + '.json', JSON.stringify(spec, null, 2), 'utf-8');
  console.log(`✓ ${m.id} | ${fin?.title} (메타만)`);
}
console.log(`\nsaved → ${OUT_DIR}`);
