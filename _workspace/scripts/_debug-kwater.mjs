import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const ID = '15056653';
const meta = JSON.parse(await readFile(fileURLToPath(new URL(`../page-meta/${ID}.json`, import.meta.url)), 'utf-8'));
const html = await readFile(fileURLToPath(new URL(`../page-html/${ID}.html`, import.meta.url)), 'utf-8');

console.log('=== 분류 결과 ===');
console.log('type:', meta.type, '/ hasReq:', meta.has_request_table, '/ hasResp:', meta.has_response_table);
console.log('endpoints:', meta.endpoints);
console.log('externals:', meta.externals);
console.log('operations:', meta.operations);
console.log();
console.log('=== raw HTML 키워드 위치 ===');
console.log('요청변수 idx:', html.indexOf('요청변수'));
console.log('출력결과 idx:', html.indexOf('출력결과'));
console.log('caption 태그 수:', (html.match(/<caption/g) || []).length);
console.log();
console.log('=== caption 단순 매칭 ===');
console.log('단순:', /<caption[^>]*>[^<]*요청변수/i.test(html));
console.log('멀티:', /<caption[^>]*>[\s\S]*?요청변수/i.test(html));
console.log();
console.log('=== caption 태그들 ===');
const caps = [...html.matchAll(/<caption[^>]*>[\s\S]{0,400}?<\/caption>/g)].map(m => m[0]);
for (const c of caps.slice(0, 4)) {
  console.log('  ', c.replace(/\s+/g, ' ').slice(0, 250));
}
