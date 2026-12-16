#!/usr/bin/env node
// Công cụ dòng lệnh của một làn, tách khỏi `tf-lo`.
//
//   node bin/tf-lan.mjs <lệnh-con> <thư-mục-tính-năng> [tuỳ chọn] [--gio <epoch giây>] [--json]
//
// Đối số đầu là thư mục tính năng (`<workDir>/<tính-năng>`). Mã thoát: 0 = được; 1 = từ chối vì điều kiện chưa đạt;
// 2 = gọi sai hoặc dữ liệu hỏng; 75 = hết hạn chờ. Lệnh cần giờ nhận `--gio`, không có thì lấy giờ máy.
// Thân lệnh nằm ở `lib/lan/`, mỗi nhóm lệnh một tệp: thêm lệnh-con vào nhóm có sẵn trong `lib/lan/<tệp>.mjs`.
// Nhóm chưa có tệp thì lệnh của nó thoát 2 và nói lệnh chưa có trong bản này.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { checkTicketNames } from '../lib/deps/ticket-worktree.mjs';
import { UsageError } from '../lib/lan/loi.mjs';

const LAN_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'lib', 'lan');
const TOOL_PATH = fileURLToPath(import.meta.url);

/** Danh sách đủ lệnh-con của cả lô, theo tệp nhóm lệnh nạp phần thân (ticket 01: lenh-mo; ticket 02: lenh-chay; ticket 04: lenh-thu). */
export const GROUPS = Object.freeze({
  'lenh-mo': ['kiem', 'duyet', 'nhan', 'xem', 'hoi', 'tra-loi'],
  'lenh-chay': ['xong-moc', 'cho', 'ghi-review', 'kiem-day-du', 'xong'],
  'lenh-thu': ['ghi-loi', 'bang-thu'],
});

const COMMON_OPTIONS = { json: { type: 'boolean' }, gio: { type: 'string' }, help: { type: 'boolean', short: 'h' } };

function fail(message, code = 2) {
  process.stderr.write(`${message}\n`);
  process.exitCode = code;
}

/** Nhóm chứa lệnh-con `name`, hoặc null khi lệnh không có trong danh sách. */
const groupOf = (name) => Object.keys(GROUPS).find((g) => GROUPS[g].includes(name)) ?? null;

async function main(argv) {
  const [name, ...rest] = argv;
  if (!name) return fail('Thiếu lệnh-con.');
  if (name === '--help' || name === '-h') {
    process.stdout.write(`Cách dùng: node bin/tf-lan.mjs <lệnh-con> <thư-mục-tính-năng> [--gio <epoch giây>] [--json]\nLệnh-con: ${Object.values(GROUPS).flat().join(', ')}\n`);
    return;
  }
  const group = groupOf(name);
  if (group === null) return fail(`Lệnh-con không có: ${name}`);
  const file = path.join(LAN_DIR, `${group}.mjs`);
  if (!fs.existsSync(file)) return fail(`Lệnh ${name} chưa có trong bản này.`);
  const command = (await import(pathToFileURL(file).href)).COMMANDS?.[name];
  if (!command) return fail(`Lệnh ${name} chưa có trong bản này.`);

  let parsed;
  try {
    parsed = parseArgs({ args: rest, options: { ...COMMON_OPTIONS, ...command.options }, allowPositionals: true, strict: true });
  } catch (err) {
    return fail(err.message);
  }
  const { values, positionals } = parsed;
  if (positionals.length !== 1) return fail('Cần đúng một thư mục tính năng.');
  // Tên tính năng qua mẫu cho phép trước mọi thao tác (kể cả lệnh git).
  const dir = path.resolve(positionals[0]);
  const feature = path.basename(dir);
  const bad = checkTicketNames(feature, '1');
  if (bad !== null && bad.startsWith('tên tính năng')) return fail(bad);
  if (!fs.existsSync(dir) || !fs.statSync(dir).isDirectory()) return fail(`Không phải thư mục: ${positionals[0]}`);
  let gio = Math.floor(Date.now() / 1000);
  if (values.gio !== undefined) {
    if (!/^\d+$/.test(values.gio)) return fail(`--gio phải là số nguyên giây (epoch) từ 0 trở lên: ${values.gio}`);
    gio = Number(values.gio);
  }

  let result;
  try {
    result = await command.run({ dir, feature, values, gio, toolPath: TOOL_PATH });
  } catch (err) {
    if (err instanceof UsageError) return fail(err.message);
    return fail(`Lỗi: ${err.message}`);
  }
  process.stdout.write(values.json ? `${JSON.stringify(result.json, null, 2)}\n` : `${result.text}\n`);
  process.exitCode = result.exitCode;
}

await main(process.argv.slice(2));
