import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const html = await readFile(fileURLToPath(new URL('../page-html/15056653.html', import.meta.url)), 'utf-8');

// Table #1 (= 첫 변수표) 위치 찾기
const tables = [...html.matchAll(/<table[^>]*>[\s\S]*?<\/table>/gi)].map(m => m[0]);
const t1 = tables[1];

// 모든 tr 추출
const trs = [...t1.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)].map(m => m[1]);
console.log(`Table #1 의 tr 개수: ${trs.length}`);

// 첫 3개 tr 출력 (헤더 + 데이터 2개)
for (let i = 0; i < Math.min(3, trs.length); i++) {
  console.log(`\n--- tr #${i} ---`);
  const trHtml = trs[i];
  console.log(`raw (first 400 chars):`);
  console.log(trHtml.slice(0, 400).replace(/\s+/g, ' '));
  console.log();
  // td/th 추출
  const cells = [...trHtml.matchAll(/<(?:td|th)[^>]*>([\s\S]*?)<\/(?:td|th)>/gi)].map(m => m[1].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim());
  console.log(`cells (${cells.length}): [${cells.join(' | ')}]`);
}
