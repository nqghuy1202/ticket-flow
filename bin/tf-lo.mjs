#!/usr/bin/env node
// Lệnh dòng lệnh mỏng trên module logic ticket (`lib/tickets/`).
//
//   node bin/tf-lo.mjs <lệnh-con> <thư-mục-lô> [--json]
//
// Mã thoát: 0 = lô hợp lệ; 1 = lô có lỗi; 2 = gọi sai (lệnh-con lạ, thiếu/không đọc được thư mục).
// Thêm lệnh-con: thêm một mục vào COMMANDS (khai `options` riêng nếu cần), không phải sửa phần khác.
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { formatBatch, isTicketFileName, readBatch } from '../lib/tickets/index.mjs';

/** Tuỳ chọn dùng chung cho mọi lệnh-con. */
const COMMON_OPTIONS = {
  json: { type: 'boolean', default: false },
  help: { type: 'boolean', short: 'h', default: false },
};

/** Đọc các tệp ticket của thư mục lô thành { name, content } (chỉ tệp `NN-….md`, sắp theo tên). */
function loadBatchFiles(dir) {
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .filter((e) => e.isFile() && isTicketFileName(e.name))
    .map((e) => e.name)
    .sort()
    .map((name) => ({ name, content: fs.readFileSync(path.join(dir, name), 'utf8') }));
}

/**
 * Lệnh-con: `run({ dir, values })` trả { exitCode, json, text }.
 * `json` in khi có --json, `text` in khi không.
 */
const COMMANDS = {
  kiem: {
    usage: 'kiem <thư-mục-lô> [--json]',
    description: 'Đọc lô ticket và báo lỗi lô (thiếu tiêu chí, chặn tới số không có, vòng phụ thuộc, trùng số, trạng thái sai).',
    options: {},
    run({ dir }) {
      const batch = readBatch(loadBatchFiles(dir));
      return {
        exitCode: batch.ok ? 0 : 1,
        json: { ok: batch.ok, dir, tickets: batch.tickets, errors: batch.errors },
        text: formatBatch(batch),
      };
    },
  },
};

function usage() {
  const lines = ['Cách dùng: node bin/tf-lo.mjs <lệnh-con> <thư-mục-lô> [--json]', '', 'Lệnh-con:'];
  for (const c of Object.values(COMMANDS)) lines.push(`  ${c.usage}`, `      ${c.description}`);
  lines.push('', 'Mã thoát: 0 lô hợp lệ, 1 lô có lỗi, 2 gọi sai.');
  return lines.join('\n');
}

function fail(message) {
  process.stderr.write(`${message}\n\n${usage()}\n`);
  process.exitCode = 2;
}

function main(argv) {
  const [name, ...rest] = argv;
  if (!name) return fail('Thiếu lệnh-con.');
  if (name === '--help' || name === '-h') {
    process.stdout.write(`${usage()}\n`);
    return;
  }
  const command = Object.hasOwn(COMMANDS, name) ? COMMANDS[name] : null;
  if (!command) return fail(`Lệnh-con không có: ${name}`);

  let parsed;
  try {
    parsed = parseArgs({ args: rest, options: { ...COMMON_OPTIONS, ...command.options }, allowPositionals: true, strict: true });
  } catch (err) {
    return fail(err.message);
  }
  const { values, positionals } = parsed;
  if (values.help) {
    process.stdout.write(`${usage()}\n`);
    return;
  }
  if (positionals.length !== 1) return fail('Cần đúng một thư mục lô.');
  const dir = positionals[0];
  if (!fs.existsSync(dir) || !fs.statSync(dir).isDirectory()) return fail(`Không phải thư mục: ${dir}`);

  let result;
  try {
    result = command.run({ dir, values });
  } catch (err) {
    return fail(`Không đọc được lô: ${err.message}`);
  }
  process.stdout.write(values.json ? `${JSON.stringify(result.json, null, 2)}\n` : `${result.text}\n`);
  process.exitCode = result.exitCode;
}

main(process.argv.slice(2));
