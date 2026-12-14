// Khóa hiện trạng của lời chính lệnh chạy lô (commands/begin.md) khi gọn lời: mọi lệnh gọi công cụ ghi trong lời chính
// vẫn còn đủ (không bỏ, không đổi) và chạy thật được trên lô tạm.
// - danh sách lệnh công cụ mong đợi là danh sách đã có trước lượt gọn lời; lời chính phải chứa đủ và không thêm lệnh lạ;
// - từng lệnh được lấy ra, thay chỗ giữ chỗ, chạy như tiến trình con trên lô tạm (kèm tiền đề nếu lệnh cần), phải thoát 0;
// - lệnh bị gõ sai tên hay tuỳ chọn thì chạy đỏ, nên phép thử có răng.
// Dữ liệu cố định, không mạng, không git.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PACKAGE_ROOT, createContext, parseFrontmatter } from '../lib/check/index.mjs';
import { readMainWithSplits } from '../lib/check/tep-tach.mjs';

const ctx = createContext(PACKAGE_ROOT);
const fm = parseFrontmatter(ctx.read('commands/begin.md'));
assert.ok(fm.ok, fm.error);
// Lời chính thô (phần lõi) và lời chính mở rộng bằng các tệp tách của phần dài: lệnh công cụ nằm ở một trong hai chỗ.
const MAIN_RAW = fm.body;
const MAIN = readMainWithSplits(ctx);

const R = 'node "${CLAUDE_PLUGIN_ROOT}/bin/';
const EXPECTED = [
  `${R}tf-config.mjs" show --json`,
  `${R}tf-lo.mjs" mo-chang "<lô>" --ticket <NN> --chang <chặng>`,
  `${R}tf-lo.mjs" dong-chang "<lô>" --ticket <NN> --chang <chặng>`,
  `${R}tf-lo.mjs" ghi-truot "<lô>" --ticket <NN> --loai <loại> --ly-do "<lý do một dòng, tối đa 200 ký tự>"`,
  `${R}tf-lo.mjs" bat-dau-phien "<lô>" --repo "<gốc>" --json`,
  `${R}tf-lo.mjs" gop-cuoi "<lô>"`,
  `${R}tf-lo.mjs" bat-dau-kiem "<lô>" --diem-kiem <mã-commit> --phu <số,số>`,
  `${R}tf-lo.mjs" ket-thuc-kiem "<lô>" --ket-qua <xanh|do> --diem-kiem <mã-commit> --phu <số,số>`,
  // Luồng dừng ngày lượt đầu (ticket 09): việc kiểm kế tiếp, hai câu hỏi một lần, ghi chú sau review.
  `${R}tf-lo.mjs" kiem-ke-tiep "<lô>" --repo "<gốc>" --json`,
  `${R}tf-lo.mjs" hoi-moi-truong-thu "<lô>" --repo "<gốc>" --json`,
  `${R}tf-lo.mjs" ghi-tra-loi-moi-truong-thu "<lô>" --tra-loi <câu-trả-lời>`,
  `${R}tf-lo.mjs" ghi-tra-loi-nhanh-lo-cu "<lô>" --tra-loi <câu-trả-lời>`,
  `${R}tf-lo.mjs" ghi-chu-sau "<lô>" --ticket <NN> --ghi-chu "<ghi chú để sau, một dòng>"`,
  `${R}tf-lo.mjs" giao-viec "<lô>/<tệp>" --dang sua-ghi-chu --worktree "<worktree>" --nhanh-lo "lo/<f>" --nhanh-ticket "ticket/<f>/<NN>" --ghi-chu "<ghi chú sửa ngay>" --ra-tep`,
  `${R}tf-lo.mjs" mo-cho "<lô>" --ticket <NN>`,
  `${R}tf-lo.mjs" dong-cho "<lô>" --ticket <NN>`,
  `${R}tf-lo.mjs" kiem "<lô>"`,
  `${R}tf-lo.mjs" kiem "<lô>" --json`,
  `${R}tf-lo.mjs" dung-thu-muc-lo "<worktree-lô>" --checkout-chinh "<gốc>"`,
  `${R}tf-lo.mjs" ban-do "<bản-đồ>" --json`,
  `${R}tf-lo.mjs" ban-do-vung-cu "<bản-đồ>" --tep "<tệp>,<tệp>…" --json`,
  `${R}tf-lo.mjs" frontier "<lô>" --json`,
  `${R}tf-lo.mjs" ghi "<lô>/<tệp>" --trang-thai bi-chan --ly-do "<reason>"`,
  // Luồng nhiều worktree: nhận ticket, nộp ticket, cách review, review cả lô, mốc lô xanh (hai lệnh nhận và nộp cần git thật, chạy ở lenh-begin-luong-nhieu-worktree.test.mjs).
  `${R}tf-lo.mjs" nhan-ticket "<lô>" --ticket <NN> --checkout-chinh "<gốc>" --thu-muc-lo "<worktree-lô>" --ra-tep`,
  `${R}tf-lo.mjs" nop-ticket "<lô>" --ticket <NN> --checkout-chinh "<gốc>" --thu-muc-lo "<worktree-lô>"`,
  `${R}tf-lo.mjs" nop-ticket "<lô>" --ticket <NN> --checkout-chinh "<gốc>" --thu-muc-lo "<worktree-lô>" --chi-kiem`,
  `${R}tf-lo.mjs" cach-review "<lô>" --json`,
  `${R}tf-lo.mjs" giao-viec-lo "<lô>" --worktree "<worktree-lô>" --nhanh-lo "lo/<f>" --nhanh-dich "<đích>" --ra-tep`,
  `${R}tf-lo.mjs" lo-xanh "<lô>"`,
  `${R}tf-lo.mjs" bat-dau-review-lo "<lô>"`,
  `${R}tf-lo.mjs" ket-thuc-review-lo "<lô>"`,
  `${R}tf-lo.mjs" giao-viec "<lô>/<tệp>" --dang thuc-hien --worktree "<worktree>" --nhanh-lo "lo/<f>" --nhanh-ticket "ticket/<f>/<NN>" --ra-tep`,
  `${R}tf-lo.mjs" giao-viec "<lô>/<tệp>" --dang review --worktree "<worktree>" --nhanh-lo "lo/<f>" --nhanh-ticket "ticket/<f>/<NN>" --ra-tep`,
  `${R}tf-lo.mjs" giao-viec "<lô>/<tệp>" --dang review-lai --worktree "<worktree>" --nhanh-lo "lo/<f>" --nhanh-ticket "ticket/<f>/<NN>" --ly-do-truot "<lý-do-trượt>" --ra-tep`,
  `${R}tf-lo.mjs" giao-viec "<lô>/<tệp>" --dang sua-lai --worktree "<worktree>" --nhanh-lo "lo/<f>" --nhanh-ticket "ticket/<f>/<NN>" --ly-do-truot "<lý-do-trượt>" --ra-tep`,
  // Giữ context sạch (ticket 07): nhận báo cáo bằng lệnh nhận báo cáo, việc ngoài mục tiêu và mốc nghỉ sạch.
  `${R}tf-lo.mjs" nhan-bao-cao "<lô>" --ticket <NN> --dang <dạng>`,
  `${R}tf-lo.mjs" ghi-ngoai-muc-tieu "<lô>" --nguon dieu-phoi --ticket <NN> --mo-ta "<một dòng, tối đa 200 ký tự>"`,
  `${R}tf-lo.mjs" ghi-moc-nghi "<lô>" --repo "<gốc>" --json`,
  `${R}tf-lo.mjs" ghi "<lô>/<tệp>" --trang-thai can-nguoi --ly-do "<ticket thiếu hay sai ở đâu>"`,
  `${R}tf-lo.mjs" ghi "<lô>/<tệp>" --trang-thai dat --sua <số lần đã sửa> --test "<test liên quan agent đã chạy: kết quả>" --kiem-bang "<được kiểm bằng gì>" --review "<kết luận review hoặc lời ghi ở trên>" --model "thực hiện <model>; review <model>" --nhanh "ticket/<f>/<NN> → lo/<f>" --tich-het`,
  `${R}tf-lo.mjs" giay-chang "<lô>" --ticket <NN> --json`,
  `${R}tf-lo.mjs" ghi "<lô>/<tệp>" --trang-thai hong --sua <số lần đã sửa> --ly-do "<lý do trượt lần cuối>" --test "<kết quả test>" --kiem-bang "<được kiểm bằng gì>" --review "<kết luận review>" --model "thực hiện <model>; review <model>" --nhanh "ticket/<f>/<NN>"`,
  `${R}tf-lo.mjs" bao-cao-thu "<lô>" --json`,
  `${R}tf-lo.mjs" tong-hop "<lô>" --json`,
  // Ticket 12: kiểm sự kiện, số đo lượt, lỗi lặp và sổ sự kiện.
  `${R}tf-lo.mjs" kiem-su-kien "<lô>/<tệp>" --repo "<worktree-lô>"`,
  `${R}tf-lo.mjs" ghi-luot "<lô>" --ticket <NN> --goi-cong-cu <số> --token <số> --commit <số> --giay-hook <số> --lan-test <số> --lan-typecheck <số>`,
  `${R}tf-lo.mjs" phat-hien-ket "<lô>" --ticket <NN> --dau "<đoạn đầu ra lỗi nguyên văn>"`,
  `${R}tf-lo.mjs" phat-hien-ket "<lô>" --ticket <NN> --dang bao-cao --dau "<nội dung báo cáo gửi lại>"`,
  `${R}tf-lo.mjs" ghi "<lô>/<tệp>" --trang-thai can-nguoi --ly-do "<dấu lỗi lặp và ticket cần người xem>"`,
  `${R}tf-lo.mjs" su-kien-them "<lô>" --ticket "<f>/<NN>" --su-kien "<một dòng, tối đa 200 ký tự>"`,
  `${R}tf-lo.mjs" su-kien-go "<lô>" --ticket "<f>/<NN>" --su-kien "<sự kiện sai nguyên văn>" --ly-do "<một dòng lý do>"`,
];

/** Lệnh công cụ có tham số (không tính dòng chỉ nêu tên công cụ) của văn bản, theo thứ tự xuất hiện, không trùng. */
function toolCommands(text) {
  const all = [...text.matchAll(/(?:```[^\n]*\n([\s\S]*?)```|`(node "\$\{CLAUDE_PLUGIN_ROOT\}[^`]*)`)/g)]
    .flatMap((m) => (m[1] ?? m[2]).split('\n'))
    .map((l) => l.trim())
    .filter((l) => l.startsWith(R) && /\.mjs" \S/.test(l));
  return [...new Set(all)];
}

const cleanEnv = () => Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_')));

function sh(command, cwd) {
  const env = { ...cleanEnv(), CLAUDE_PLUGIN_ROOT: PACKAGE_ROOT, PATH: `${path.dirname(process.execPath)}${path.delimiter}${process.env.PATH ?? ''}` };
  const r = spawnSync('sh', ['-c', command], { cwd, env, encoding: 'utf8' });
  return { status: r.status, out: `${r.stdout}${r.stderr}` };
}

const MAP = '# Bản đồ\n\n**Commit:** abcdef1\n\n## Mã\n\n**Đường dẫn:** lib/\n**Mô tả:** mã\n';
const TICKET =
  '# 1: Chức năng\n\n**What to build:** việc\n\n**Blocked by:** None\n\n**Status:** dang-chay\n\n## Sự kiện đã kiểm\n\n- `lib/a.mjs`: `foo`\n\n- [ ] tiêu chí một\n';

/** Repo tạm có cấu hình, lô `lo-thu` với ticket 01 đang chạy, spec và bản đồ. */
function makeRepo(t) {
  const repo = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'ticket-flow-khoa-loi-chinh-')));
  t.after(() => fs.rmSync(repo, { recursive: true, force: true }));
  fs.mkdirSync(path.join(repo, '.git'));
  fs.mkdirSync(path.join(repo, '.claude'), { recursive: true });
  fs.writeFileSync(path.join(repo, '.claude', 'ticket-flow.json'), JSON.stringify({ targetBranch: 'main' }));
  const lot = path.join(repo, '.scratch', 'lo-thu', 'issues');
  fs.mkdirSync(lot, { recursive: true });
  const file = path.join(lot, '01-chuc-nang.md');
  fs.writeFileSync(file, TICKET);
  fs.writeFileSync(path.join(repo, '.scratch', 'lo-thu', 'spec.md'), '# spec\n');
  // Mã mà mục "Sự kiện đã kiểm" của ticket nêu, để lệnh kiểm sự kiện thấy đủ ký hiệu (--repo là thư mục lô).
  fs.mkdirSync(path.join(repo, 'lib'));
  fs.writeFileSync(path.join(repo, 'lib', 'a.mjs'), 'export const foo = 1;\n');
  const map = path.join(repo, 'ban-do.md');
  fs.writeFileSync(map, MAP);
  // Checkout chính giả có sẵn thư mục phụ thuộc mặc định, để lệnh dựng thư mục lô có gì để liên kết.
  const main = path.join(repo, 'goc');
  fs.mkdirSync(path.join(main, 'node_modules'), { recursive: true });
  return { repo, lot, file, map, main };
}

/** Điền chỗ giữ chỗ bằng giá trị thử hợp lệ. */
function fill(command, env) {
  const values = [
    ['<lô>/<tệp>', env.file],
    ['<lô>', env.lot],
    ['<bản-đồ>', env.map],
    ['<NN>', '01'],
    ['<worktree-lô>', env.repo],
    ['<gốc>', env.main],
    ['<f>', 'lo-thu'],
    ['<chặng>', 'thuc-hien'],
    ['<loại>', 'review'],
    ['<xanh|do>', 'xanh'],
    ['<mã-commit>', 'abc1234'],
    ['<số,số>', '1'],
    ['<câu-trả-lời>', / ghi-tra-loi-nhanh-lo-cu /.test(command) ? 'khong-gop' : 'chay-tiep'],
    ['<ghi chú để sau, một dòng>', 'đặt tên lại hàm cho rõ'],
    ['<ghi chú sửa ngay>', 'sửa lỗi chính tả trong chú thích'],
    ['<số lần đã sửa>', env.sua ?? '0'],
    ['<tệp>,<tệp>…', 'lib/a.mjs,lib/b.mjs'],
    ['<lý do một dòng, tối đa 200 ký tự>', 'thiếu test ca rỗng'],
    ['<worktree>', path.join(env.repo, 'wt')],
    ['<lý-do-trượt>', 'test đỏ'],
    ['<reason>', 'chờ ticket 02'],
    ['<ticket thiếu hay sai ở đâu>', 'tiêu chí hai lệch code'],
    ['<test liên quan agent đã chạy: kết quả>', 'test a: xanh'],
    ['<được kiểm bằng gì>', 'review độc lập'],
    ['<kết luận review hoặc lời ghi ở trên>', 'ĐẠT; ghi chú: không có'],
    ['<đích>', 'main'],
    ['<model>', 'sonnet'],
    ['<lý do trượt lần cuối>', 'review trượt'],
    ['<kết quả test>', 'đỏ'],
    ['<kết luận review>', 'TRƯỢT'],
    ['<số>', '7'],
    ['<đoạn đầu ra lỗi nguyên văn>', 'hook: lint lỗi'],
    ['<nội dung báo cáo gửi lại>', 'báo cáo xong'],
    ['<dấu lỗi lặp và ticket cần người xem>', 'hook lỗi lặp'],
    ['<một dòng, tối đa 200 ký tự>', 'chạy npm test từ gốc'],
    ['<sự kiện sai nguyên văn>', 'chạy npm test từ gốc'],
    ['<một dòng lý do>', 'lệnh đã đổi'],
    ['<dạng>', 'thuc-hien'],
  ];
  let out = command;
  for (const [k, v] of values) out = out.replaceAll(k, v);
  assert.doesNotMatch(out, /<[^>\n]+>/, `còn chỗ giữ chỗ chưa thay trong: ${out}`);
  return out;
}

/** Tiền đề của lệnh (lệnh khác phải chạy trước trên cùng lô), theo tên lệnh-con và trạng thái cần có. */
function preludes(command) {
  const pre = [];
  if (/ dong-chang /.test(command)) pre.push(command.replace(' dong-chang ', ' mo-chang '));
  if (/ dong-cho /.test(command)) pre.push(command.replace(' dong-cho ', ' mo-cho '));
  if (/ ket-thuc-kiem /.test(command)) pre.push(`${R}tf-lo.mjs" bat-dau-kiem "<lô>"`);
  if (/ ket-thuc-review-lo /.test(command)) pre.push(`${R}tf-lo.mjs" bat-dau-review-lo "<lô>"`);
  if (/ su-kien-go /.test(command)) pre.push(`${R}tf-lo.mjs" su-kien-them "<lô>" --ticket "<f>/<NN>" --su-kien "<sự kiện sai nguyên văn>"`);
  if (/--trang-thai hong/.test(command)) pre.push(`${R}tf-lo.mjs" ghi-truot "<lô>" --ticket <NN> --loai <loại> --ly-do "<lý do một dòng, tối đa 200 ký tự>"`);
  return pre;
}

/** Chạy từng lệnh trên lô tạm riêng (kèm tiền đề); trả danh sách lệnh không thoát 0. */
function failingCommands(commands, t) {
  const failures = [];
  for (const cmd of commands) {
    const env = makeRepo(t);
    const full = fill(cmd, env);
    // Lệnh nhận báo cáo cần tệp báo cáo agent đã ghi (đúng đường dẫn bao-cao/<NN>-<dạng>.md trong thư mục lô).
    if (/ nhan-bao-cao /.test(cmd)) {
      fs.mkdirSync(path.join(env.lot, 'bao-cao'), { recursive: true });
      fs.writeFileSync(path.join(env.lot, 'bao-cao', '01-thuc-hien.md'), 'KẾT LUẬN: ĐẠT\nLỗi phải sửa:\n- không có\n');
    }
    for (const p of preludes(cmd)) {
      const r = sh(fill(p, env), env.repo);
      assert.equal(r.status, 0, `tiền đề ${p}\n${r.out}`);
    }
    const r = sh(full, env.repo);
    if (r.status !== 0) failures.push({ cmd, status: r.status, out: r.out.slice(0, 300) });
  }
  return failures;
}

test('lời chính còn đủ mọi lệnh gọi công cụ đã có, không bỏ và không đổi lệnh nào', () => {
  const found = [...new Set([...toolCommands(MAIN_RAW), ...toolCommands(MAIN)])];
  for (const cmd of EXPECTED) assert.ok(found.includes(cmd), `lời chính mất lệnh: ${cmd}`);
  assert.deepEqual(found.filter((c) => !EXPECTED.includes(c)), [], 'lời chính có lệnh công cụ lạ so với danh sách đã khóa');
});

// Hai lệnh nhận ticket và nộp ticket cần repo git thật (nhánh lô, worktree): chạy thật ở lenh-begin-luong-nhieu-worktree.test.mjs.
const needsGit = (c) => / (nhan-ticket|nop-ticket) /.test(c);
const runnable = () => [...new Set([...toolCommands(MAIN_RAW), ...toolCommands(MAIN)])].filter((c) => !needsGit(c));

test('mọi lệnh gọi công cụ trong lời chính lấy ra và chạy thật trên lô tạm, thoát 0', (t) => {
  assert.deepEqual(failingCommands(runnable(), t), []);
});

test('lệnh bị gõ sai tên hay tuỳ chọn thì chạy đỏ (mã thoát 2), nên phép thử lệnh có răng', (t) => {
  const wrongName = runnable().map((c) => c.replace('" frontier "', '" frontierr "'));
  assert.ok(failingCommands(wrongName, t).some((f) => f.cmd.includes('frontierr') && f.status === 2));
  const wrongFlag = runnable().map((c) => c.replace('--trang-thai', '--trang-thaii'));
  assert.ok(failingCommands(wrongFlag, t).some((f) => f.cmd.includes('--trang-thaii') && f.status === 2));
  const wrongLoai = runnable().map((c) => c.replace('--ticket <NN> --loai', '--ticket <NN> --loaii'));
  assert.ok(failingCommands(wrongLoai, t).some((f) => f.cmd.includes('--loaii') && f.status !== 0));
});
