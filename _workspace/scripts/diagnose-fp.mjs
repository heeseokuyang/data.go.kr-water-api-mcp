// 626건 매칭 컨텍스트 진단:
// 각 항목에서 매칭된 키워드의 좌우 ±12자를 출력 → fp 결합어 발굴용
// 입력: _workspace/water-core-candidates.json
// 출력: stdout (사람이 훑어보고 NOISE_CONTEXTS 추가)

import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const SRC = fileURLToPath(new URL('../water-core-candidates.json', import.meta.url));
const OUT = fileURLToPath(new URL('../diagnose-fp.md', import.meta.url));
const data = JSON.parse(await readFile(SRC, 'utf-8'));

// 키워드별로 컨텍스트 모음 (중복 제거)
const byKw = new Map();
for (const it of data.items) {
  const bag = [it.title || '', it.description || '', it.keywords || ''].join(' / ');
  for (const kw of it.matched_keywords) {
    let idx = 0;
    while ((idx = bag.indexOf(kw, idx)) !== -1) {
      const ctx = bag.slice(Math.max(0, idx - 12), idx + kw.length + 12).replace(/\s+/g, ' ');
      if (!byKw.has(kw)) byKw.set(kw, new Map());
      const m = byKw.get(kw);
      m.set(ctx, (m.get(ctx) || 0) + 1);
      idx += kw.length;
    }
  }
}

const lines = [];
lines.push('# 매칭 컨텍스트 진단 (fp 발굴용)');
lines.push('');
for (const [kw, ctxMap] of [...byKw.entries()].sort()) {
  const top = [...ctxMap.entries()].sort((a, b) => b[1] - a[1]).slice(0, 25);
  lines.push(`## ${kw} (총 ${[...ctxMap.values()].reduce((s, v) => s + v, 0)} 매칭)`);
  for (const [ctx, n] of top) {
    lines.push(`- (${n}) ${ctx}`);
  }
  lines.push('');
}
const out = lines.join('\n');
await writeFile(OUT, out, 'utf-8');
console.log(out);
