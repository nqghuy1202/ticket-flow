// Lệnh /start bám thẻ mục tiêu: bước ghi thẻ, chờ duyệt rồi mới ghi nhận duyệt (cả đường nhanh), in lại thẻ mỗi vòng,
// nhãn `[ngoài mục tiêu]`, hai trạng thái mới ở bước 1, và mọi lệnh gọi công cụ trong lời lệnh chạy được trên lô tạm.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PACKAGE_ROOT, createContext, parseFrontmatter } from '../lib/check/index.mjs';
import { CONFIG_FILE } from '../lib/config/index.mjs';

const ctx = createContext(PACKAGE_ROOT);
const body = parseFrontmatter(ctx.read('commands/start.md')).body;

function section(text, heading) {
  const lines = text.split('\n');
  const start = lines.findIndex((l) => l.startsWith(`## ${heading}`));
  assert.ok(start !== -1, `thiếu mục "## ${heading}"`);
  const end = lines.findIndex((l, i) => i > start && l.startsWith('## '));
  return lines.slice(start, end === -1 ? undefined : end).join('\n');
}

test('bước 3 có bước ghi thẻ mục tiêu bốn mục, áp cho cả đường nhanh và đường đầy đủ', () => {
  const s3 = section(body, 'Bước 3');
  assert.match(s3, /Ghi thẻ mục tiêu \(cả đường nhanh, cả đường đầy đủ\)/);
  assert.match(s3, /<workDir>\/<tính-năng>\/muc-tieu\.md/);
  for (const h of ['Vấn đề cần giải quyết', 'Làm gì', 'Kết quả mong muốn', 'Ngoài phạm vi']) {
    assert.ok(s3.includes(`## ${h}`), `thẻ thiếu mục ${h}`);
  }
  assert.match(s3, /`- M1: …`/);
});

test('câu chờ người dùng duyệt đứng trước lệnh ghi nhận duyệt; chưa duyệt thì không sang spec hay ticket', () => {
  const s3 = section(body, 'Bước 3');
  const wait = s3.search(/Trình thẻ cho người dùng duyệt rồi dừng, chờ câu trả lời/);
  const approve = s3.indexOf('tf-lo.mjs" duyet-muc-tieu');
  assert.ok(wait !== -1 && approve !== -1, 'thiếu câu chờ hoặc lệnh ghi nhận duyệt');
  assert.ok(wait < approve, 'câu chờ phải đứng trước lệnh ghi nhận duyệt');
  assert.match(s3, /Chỉ sau khi người dùng đồng ý mới chạy lệnh ghi nhận duyệt/);
  assert.match(s3, /Chưa duyệt thẻ thì không sang bước spec hay ticket/);
  // Lệnh ghi nhận duyệt chỉ xuất hiện đúng một lần trong lời lệnh, sau câu chờ.
  assert.equal(body.split('duyet-muc-tieu <').length - 1, 1);
});

test('bước 1 nhận thêm hai trạng thái: đã có thẻ chưa duyệt, thẻ đã duyệt chưa có spec hay ticket', () => {
  const s1 = section(body, 'Bước 1');
  assert.match(s1, /\*\*Đã có thẻ, chưa duyệt:\*\*/);
  assert.match(s1, /\*\*Thẻ đã duyệt, chưa có spec hay ticket:\*\*/);
  assert.match(s1, /chưa duyệt thì không sang spec hay ticket/);
});

test('từ vòng thứ hai mỗi vòng in lại thẻ đang chốt; câu mở thêm việc ngoài dòng mục tiêu gắn nhãn [ngoài mục tiêu]', () => {
  const s3 = section(body, 'Bước 3');
  assert.match(s3, /Từ vòng thứ hai, mỗi vòng mở đầu bằng việc in lại thẻ mục tiêu đang chốt/);
  assert.match(s3, /không thuộc dòng mục tiêu nào thì gắn nhãn `\[ngoài mục tiêu\]`/);
});

test('bước 4 gọi lệnh in ràng buộc của công cụ thay cho danh sách chép tay; bước 5 có dòng cho thẻ chưa duyệt', () => {
  const s4 = section(body, 'Bước 4');
  assert.match(s4, /node "\$\{CLAUDE_PLUGIN_ROOT\}\/bin\/tf-lo\.mjs" rang-buoc-viet-ticket \./);
  assert.doesNotMatch(s4, /^\d+\. /m, 'không còn danh sách chép tay');
  const s5 = section(body, 'Bước 5');
  assert.match(s5, /Thẻ mục tiêu đã ghi mà chưa được duyệt: `Bước tiếp theo: trả lời để duyệt thẻ mục tiêu`/);
  assert.match(s5, /thẻ đã duyệt, đã chọn đường nhanh/);
});

test('mọi lệnh gọi công cụ trong lời lệnh chạy được trên lô tạm, thoát 0', (t) => {
  const repo = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'ticket-flow-start-')));
  t.after(() => fs.rmSync(repo, { recursive: true, force: true }));
  fs.mkdirSync(path.join(repo, '.claude'));
  fs.writeFileSync(path.join(repo, CONFIG_FILE), JSON.stringify({ targetBranch: 'main', testCommand: 'npm test' }));
  const feature = path.join(repo, '.scratch', 'tinh-nang');
  fs.mkdirSync(path.join(feature, 'issues'), { recursive: true });
  fs.writeFileSync(
    path.join(feature, 'muc-tieu.md'),
    '# Mục tiêu\n\n## Vấn đề cần giải quyết\nA.\n\n## Làm gì\n- M1: một.\n\n## Kết quả mong muốn\n- (a) x\n\n## Ngoài phạm vi\nKhông.\n',
  );
  fs.writeFileSync(
    path.join(feature, 'issues', '01-viec.md'),
    '# 01: Việc\n\n**What to build:** x\n\n**Phục vụ:** M1\n\n**Blocked by:** None\n\n**Status:** ready-for-agent\n\n**Vùng chạm:** a\n\n- [ ] một tiêu chí\n',
  );
  // Lệnh gọi công cụ lấy từ lời lệnh (khối mã và đoạn mã dòng), thay chỗ giữ chỗ bằng đường dẫn thật của lô tạm.
  const calls = [...body.matchAll(/node "\$\{CLAUDE_PLUGIN_ROOT\}\/bin\/[a-z-]+\.mjs" [a-z][^`\n]*/g)].map((m) => m[0]);
  assert.ok(calls.length >= 4, `quá ít lệnh gọi công cụ: ${calls.length}`);
  const fill = (cmd) =>
    cmd
      .replace('<workDir>/<tính-năng>', '.scratch/tinh-nang')
      .replace('<thư mục lô>', '.scratch/tinh-nang/issues')
      .replace(/ show$/, ' show --json');
  const names = calls.map((c) => c.match(/bin\/([a-z-]+)\.mjs" ([a-z-]+)/).slice(1).join(' '));
  assert.ok(names.includes('tf-lo duyet-muc-tieu'), names.join(', '));
  assert.ok(names.includes('tf-lo rang-buoc-viet-ticket'), names.join(', '));
  // Duyệt thẻ trước (như người dùng đã đồng ý), rồi chạy các lệnh còn lại theo thứ tự trong lời lệnh.
  const ordered = [...calls.filter((c) => c.includes('duyet-muc-tieu')), ...calls.filter((c) => !c.includes('duyet-muc-tieu'))];
  for (const cmd of ordered) {
    const r = spawnSync('sh', ['-c', fill(cmd)], { cwd: repo, encoding: 'utf8', env: { ...process.env, CLAUDE_PLUGIN_ROOT: PACKAGE_ROOT } });
    assert.equal(r.status, 0, `${cmd}\n${r.stdout}${r.stderr}`);
  }
});
