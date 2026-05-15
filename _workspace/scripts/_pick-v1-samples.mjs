import { readFile, readdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const SW = fileURLToPath(new URL('../swagger/', import.meta.url));
const PARSED = fileURLToPath(new URL('../parsed-spec/', import.meta.url));
const FINAL = JSON.parse(await readFile(fileURLToPath(new URL('../water-core-final.json', import.meta.url)), 'utf-8'));
const item = new Map(FINAL.items.map(x => [x.id, x]));

const swIds = (await readdir(SW)).map(f => f.replace('.json', ''));
const parsedIds = (await readdir(PARSED)).map(f => f.replace('.json', ''));

console.log('=== v1 풀 201건 분포 (기관별) ===\n');
const byOrg = new Map();
for (const id of [...swIds, ...parsedIds]) {
  const it = item.get(id);
  if (!it) continue;
  const k = it.org_nm;
  if (!byOrg.has(k)) byOrg.set(k, []);
  byOrg.get(k).push({ id, title: it.title, view: it.view_cnt, source: swIds.includes(id) ? 'swagger' : 'parsed' });
}
for (const [org, items] of [...byOrg.entries()].sort((a, b) => b[1].length - a[1].length).slice(0, 12)) {
  console.log(`■ ${org} — ${items.length}건`);
}

console.log('\n=== 대표 5건 (다양한 기관·소스) ===\n');
const reps = [
  '15056653',  // K-water 실시간 수도정보 유량 (parsed)
  '15099049',  // K-water 다목적댐 운영 (swagger 또는 parsed)
  '15058316',  // 환경과학원 환경기초시설 (parsed)
  '15124967',  // 환경공단 비점오염저감 (swagger)
  '15139206',  // STANDARD 전국하천
];

for (const id of reps) {
  const it = item.get(id);
  const source = swIds.includes(id) ? 'swagger' : (parsedIds.includes(id) ? 'parsed' : '?');
  console.log(`[${id}] ${it?.title}`);
  console.log(`  기관: ${it?.org_nm}  /  조회수: ${(it?.view_cnt || 0).toLocaleString()}`);
  console.log(`  소스: ${source}  /  페이지: https://www.data.go.kr/data/${id}/openapi.do`);

  // operations 수 + 파라미터 수
  if (source === 'parsed') {
    const p = JSON.parse(await readFile(PARSED + id + '.json', 'utf-8'));
    const params = (p.operations || []).reduce((s, o) => s + (o.parameters?.length || 0), 0);
    const resp = (p.operations || []).reduce((s, o) => s + (o.response?.length || 0), 0);
    const ep = (p.endpoints || [])[0] || '-';
    console.log(`  endpoint: ${ep}`);
    console.log(`  operations: ${p.operations?.length || 0}개 / 파라미터: ${params}개 / 응답필드: ${resp}개`);
  } else if (source === 'swagger') {
    const sw = JSON.parse(await readFile(SW + id + '.json', 'utf-8'));
    const paths = Object.keys(sw.paths || {});
    const totalParams = paths.reduce((s, p) => {
      const m = sw.paths[p];
      return s + Object.values(m).reduce((ss, op) => ss + (op.parameters?.length || 0), 0);
    }, 0);
    console.log(`  endpoint base: ${sw.host || sw.basePath || '-'}`);
    console.log(`  operations(paths): ${paths.length}개 / 총 파라미터: ${totalParams}개`);
  }
  console.log();
}
