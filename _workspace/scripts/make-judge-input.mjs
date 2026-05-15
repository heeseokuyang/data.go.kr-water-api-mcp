// 617건을 LLM 판독용 compact 한 줄 포맷으로 변환
// 입력: water-core-candidates.json
// 출력: water-core-judge-input.txt  (한 줄당 한 건)
//
// 포맷: <id>|<TYPE>|<org>|<cat>|<title> | kw:<matched_keywords> | desc:<설명 첫 120자>

import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const SRC = fileURLToPath(new URL('../water-core-candidates.json', import.meta.url));
const OUT = fileURLToPath(new URL('../water-core-judge-input.txt', import.meta.url));

const data = JSON.parse(await readFile(SRC, 'utf-8'));

// 정렬: 의미 단위로 묶이도록 (제공기관 → list_type → 매칭 키워드 수 desc → id)
const items = [...data.items].sort((a, b) => {
  const o = (a.org_nm || '').localeCompare(b.org_nm || '', 'ko');
  if (o) return o;
  const t = (a.list_type || '').localeCompare(b.list_type || '');
  if (t) return t;
  const k = (b.matched_keywords?.length || 0) - (a.matched_keywords?.length || 0);
  if (k) return k;
  return (a.id || '').localeCompare(b.id || '');
});

const clip = (s, n) => (s || '').replace(/\s+/g, ' ').trim().slice(0, n);

const lines = [];
lines.push(`# 617건 LLM 판독 입력 — 정렬: 기관 → list_type → 매칭키워드수`);
lines.push(`# 포맷: <id>|<TYPE>|<org>|<cat>|<title> | kw:<...> | desc:<...>`);
lines.push('');
for (const it of items) {
  const id = (it.id || '').padEnd(11);
  const typ = (it.list_type === 'OPEN API' ? 'API' : 'STD').padEnd(3);
  const org = clip(it.org_nm, 24).padEnd(24);
  const cat = clip(it.category_nm, 6).padEnd(6);
  const title = clip(it.title, 70);
  const kws = (it.matched_keywords || []).join(',');
  const desc = clip(it.description, 120);
  lines.push(`${id}|${typ}|${org}|${cat}|${title} | kw:${kws} | desc:${desc}`);
}

await writeFile(OUT, lines.join('\n'), 'utf-8');
console.log(`saved: ${OUT}`);
console.log(`lines: ${lines.length} (data rows: ${items.length})`);
console.log('preview (first 6 rows):');
console.log(lines.slice(0, 9).join('\n'));
