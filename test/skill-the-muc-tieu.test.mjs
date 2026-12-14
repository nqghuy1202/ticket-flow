// Ba skill (grilling, to-spec, to-tickets) bám thẻ mục tiêu. Tiêu chí nói về chính văn bản của skill nên dò văn bản là cách kiểm đúng;
// mẫu ticket còn được chạy thật qua `tf-lo kiem` để chắc dòng phục vụ đọc được.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PACKAGE_ROOT, createContext } from '../lib/check/index.mjs';

const ctx = createContext(PACKAGE_ROOT);
const read = (name) => ctx.read(`skills/${name}/SKILL.md`);
const grill = read('grilling');
const spec = read('to-spec');
const tickets = read('to-tickets');
const own = (text) => text.slice(text.search(/^## ticket-flow\s*$/m));
const original = (text) => text.slice(0, text.search(/^## ticket-flow\s*$/m));
const template = /<local-ticket-template>([\s\S]*?)<\/local-ticket-template>/.exec(tickets)[1];
const sha = (text) => createHash('sha256').update(text).digest('hex');

test('mẫu ticket có dòng Phục vụ sau What to build và trước Blocked by', () => {
  const lines = template.split('\n');
  const idx = (label) => lines.findIndex((l) => l.startsWith(`**${label}:**`));
  assert.ok(idx('Phục vụ') !== -1, 'mẫu thiếu dòng Phục vụ');
  assert.ok(idx('What to build') < idx('Phục vụ') && idx('Phục vụ') < idx('Blocked by'), 'thứ tự dòng sai');
});

test('dòng Phục vụ của mẫu, đặt vào ticket thật, được công cụ kiểm lô đọc ra mã mục tiêu', (t) => {
  const base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'ticket-flow-phuc-vu-')));
  t.after(() => fs.rmSync(base, { recursive: true, force: true }));
  const dir = path.join(base, 'issues');
  fs.mkdirSync(dir);
  const line = template.split('\n').find((l) => l.startsWith('**Phục vụ:**'));
  fs.writeFileSync(path.join(dir, '01-viec.md'), `# 01: Việc\n\n**What to build:** x\n\n${line}\n\n**Blocked by:** None\n\n**Status:** ready-for-agent\n\n**Vùng chạm:** a\n\n- [ ] một tiêu chí\n`);
  const r = spawnSync(process.execPath, [path.join(PACKAGE_ROOT, 'bin', 'tf-lo.mjs'), 'kiem', dir, '--json'], { encoding: 'utf8' });
  assert.deepEqual(JSON.parse(r.stdout).tickets[0].serves, ['M1', 'M2']);
});

test('skill chia ticket nêu luật loại ticket không gắn được dòng mục tiêu nào khỏi lô và nêu cho người dùng', () => {
  const rule = own(tickets).split('\n').find((l) => l.startsWith('- **Loại ticket không gắn được mục tiêu:**'));
  assert.ok(rule, 'thiếu luật loại ticket');
  assert.match(rule, /không gắn được dòng mục tiêu nào thì loại khỏi lô/);
  assert.match(rule, /không viết tệp cho nó/);
  assert.match(rule, /nêu cho người dùng/);
});

test('skill chia ticket nêu luật dừng hỏi khi vượt ngưỡng maxTickets: 9 ticket với ngưỡng 8 dừng hỏi, 8 ticket đi tiếp', () => {
  const rule = own(tickets).split('\n').find((l) => l.startsWith('- **Dừng hỏi khi vượt ngưỡng:**'));
  assert.ok(rule, 'thiếu luật dừng hỏi');
  assert.match(rule, /`maxTickets`/);
  assert.match(rule, /dừng và hỏi người dùng tách lô hay xác nhận giữ, trước khi viết bất kỳ tệp ticket nào/);
  assert.match(rule, /9 ticket với ngưỡng 8 là vượt/);
  assert.match(rule, /8 ticket với ngưỡng 8\) hoặc ít hơn thì đi tiếp/);
});

test('skill chia ticket lấy ràng buộc bằng lệnh-con của công cụ, ghi dòng thay đổi so với bản gốc', () => {
  assert.match(own(tickets), /node "\$\{CLAUDE_PLUGIN_ROOT\}\/bin\/tf-lo\.mjs" rang-buoc-viet-ticket \./);
  const changes = own(tickets).slice(own(tickets).indexOf('Thay đổi so với bản gốc')).split('\n\n')[0];
  assert.match(changes, /Thêm khối luật thẻ mục tiêu/);
  assert.match(changes, /`\*\*Phục vụ:\*\*`/);
});

test('skill viết spec lấy vấn đề và ngoài phạm vi từ thẻ; mỗi user story thuộc ít nhất một dòng mục tiêu', () => {
  const s = own(spec);
  assert.match(s, /Problem Statement" lấy từ mục "Vấn đề cần giải quyết" của thẻ/);
  assert.match(s, /"Out of Scope" lấy từ mục "Ngoài phạm vi" của thẻ/);
  assert.match(s, /Mỗi user story thuộc ít nhất một dòng mục tiêu/);
  assert.match(s, /rang-buoc-viet-ticket \./);
  const changes = s.slice(s.indexOf('Thay đổi so với bản gốc')).split('\n\n')[0];
  assert.match(changes, /Problem Statement" và "Out of Scope" từ thẻ mục tiêu/);
});

test('skill grill in lại thẻ mỗi vòng từ vòng thứ hai và gắn nhãn [ngoài mục tiêu]', () => {
  const s = own(grill);
  assert.match(s, /từ vòng thứ hai, mỗi vòng mở đầu bằng việc in lại thẻ mục tiêu đang chốt/);
  assert.match(s, /không thuộc dòng mục tiêu nào thì gắn nhãn `\[ngoài mục tiêu\]`/);
});

test('phần gốc của ba skill chép ngoài không đổi (mẫu ticket chỉ thêm đúng dòng Phục vụ, đã ghi trong mục của gói)', () => {
  assert.equal(sha(original(grill)), 'eb82b24bc15cbfdcc30ed19ef60a663570fd5c2d89f9c569841658c4f3738744');
  assert.equal(sha(original(spec)), '20fadeaae65cdffd3b85120e9e6d5d9143ea43d104e3c78af6205bd462c5318f');
  assert.equal(sha(original(tickets).replace('**Phục vụ:** M1, M2\n\n', '')), '4663fca0742dd59e0407a4b0f119fce317a34fd788ce18af8fa60b0bf14666f3');
});
