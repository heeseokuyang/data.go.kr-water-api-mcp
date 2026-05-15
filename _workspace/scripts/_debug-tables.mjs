import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const html = await readFile(fileURLToPath(new URL('../page-html/15056653.html', import.meta.url)), 'utf-8');

// 모든 table 추출 + caption 전체 출력
const tables = [...html.matchAll(/<table[^>]*>[\s\S]*?<\/table>/gi)].map(m => m[0]);
console.log(`<table> 태그 수: ${tables.length}`);
for (let i = 0; i < tables.length; i++) {
  const cap = tables[i].match(/<caption[^>]*>([\s\S]*?)<\/caption>/i);
  const capText = cap ? cap[1].replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim() : '(no caption)';
  console.log(`\nTable #${i}: caption="${capText.slice(0, 120)}"`);
  // first tr 추출
  const firstTr = tables[i].match(/<tr[^>]*>[\s\S]*?<\/tr>/i);
  const cells = firstTr ? [...firstTr[0].matchAll(/<(?:td|th)[^>]*>([\s\S]*?)<\/(?:td|th)>/g)].map(m => m[1].replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim()) : [];
  console.log(`  첫 tr 셀: [${cells.slice(0, 6).join(' | ')}]`);
}

console.log('\n=== "요청변수" 텍스트 ±100자 컨텍스트 ===');
const idx = html.indexOf('요청변수');
console.log(html.slice(Math.max(0, idx - 80), idx + 250).replace(/\s+/g, ' '));
