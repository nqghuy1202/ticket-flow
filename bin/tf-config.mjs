#!/usr/bin/env node
// Lệnh dòng lệnh mỏng cho cấu hình ticket-flow của một repo.
//
//   tf-config [show] [--json] [--repo <thư-mục>]      in cấu hình hiệu lực (đã điền mặc định)
//   tf-config detect [--repo <thư-mục>]               in những gì dò được từ repo (JSON)
//   tf-config propose [--set khoá=giá-trị]... [--repo] in bản đề xuất (JSON, có `uncertain`: trường dò không chắc, cần hỏi;
//                                                      `downgrades`: mức suy luận chặng thực hiện cũ cao hơn mặc định, cần hỏi có hạ không), không ghi
//   tf-config write [--set khoá=giá-trị]... [--repo]   ghi đúng bản đề xuất đó (chỉ sau khi người dùng duyệt)
//
// Mã thoát: 0 được; 1 repo chưa có cấu hình (show); 2 cấu hình hoặc tham số sai.
import path from 'node:path';
import { parseArgs } from 'node:util';
import {
  CONFIG_FILE,
  buildProposal,
  formatConfig,
  formatErrors,
  getPath,
  isPlainObject,
  parseAssignment,
  resolveConfig,
} from '../lib/config/index.mjs';
import { detectRepo } from '../lib/config/detect.mjs';
import { readConfigFile, snapshotRepo, writeConfigFile } from '../lib/config/disk.mjs';

const out = (text) => process.stdout.write(`${text}\n`);
const fail = (code, text) => {
  process.stderr.write(`${text}\n`);
  process.exit(code);
};

let args;
try {
  args = parseArgs({
    allowPositionals: true,
    options: {
      repo: { type: 'string' },
      json: { type: 'boolean', default: false },
      set: { type: 'string', multiple: true, default: [] },
    },
  });
} catch (e) {
  fail(2, `Tham số sai: ${e.message}`);
}

const command = args.positionals[0] ?? 'show';
const repo = path.resolve(args.values.repo ?? process.cwd());

/** Đọc cấu hình cũ dạng đối tượng thô (null nếu chưa có); JSON hỏng thì dừng. */
function readExisting() {
  const file = readConfigFile(repo);
  if (!file.exists) return { file: file.file, raw: null };
  try {
    const raw = JSON.parse(file.text.replace(/^\uFEFF/, ''));
    if (!isPlainObject(raw)) throw new Error('không phải đối tượng JSON');
    return { file: file.file, raw };
  } catch (e) {
    return fail(2, `Tệp cấu hình ${file.file} hỏng: ${e.message}\nSửa tay hoặc xoá tệp rồi chạy lại lệnh thiết lập.`);
  }
}

function overridesFromArgs() {
  const overrides = {};
  for (const text of args.values.set) {
    const a = parseAssignment(text);
    if (!a.ok) fail(2, `--set: ${a.error}`);
    overrides[a.key] = a.value;
  }
  return overrides;
}

function proposal() {
  const { file, raw } = readExisting();
  const overrides = overridesFromArgs();
  // Cấu hình cũ (đã chốt) gợi ý thêm cho dò thời điểm sửa tài liệu ghép.
  const detection = detectRepo(snapshotRepo(repo), {
    docCoupling: getPath(raw ?? {}, 'repo.docCoupling'),
    docCouplingRule: getPath(raw ?? {}, 'repo.docCouplingRule'),
  });
  const p = buildProposal({ existing: raw, detected: detection.values, overrides });
  // Trường dò không chắc mà cấu hình cũ đã có giá trị (người dùng đã chốt) hoặc vừa được `--set` thì không hỏi lại.
  const uncertain = detection.uncertain.filter((u) => !(u.field in overrides) && getPath(raw ?? {}, u.field) === undefined);
  return { file, evidence: detection.evidence, uncertain, ...p };
}

switch (command) {
  case 'show': {
    const file = readConfigFile(repo);
    if (!file.exists) {
      fail(1, `Repo chưa có cấu hình ticket-flow (không thấy ${CONFIG_FILE} trong ${repo}).\nChạy lệnh /ticket-flow:setup để tạo.`);
    }
    const r = resolveConfig(file.text);
    if (!r.ok) fail(2, `Cấu hình ${file.file} không hợp lệ:\n${formatErrors(r.errors)}`);
    if (args.values.json) out(JSON.stringify(r.config, null, 2));
    else out(`Cấu hình ticket-flow: ${file.file}\n${formatConfig(r.config, JSON.parse(file.text.replace(/^\uFEFF/, '')))}`);
    break;
  }
  case 'detect': {
    out(JSON.stringify(detectRepo(snapshotRepo(repo)), null, 2));
    break;
  }
  case 'propose': {
    out(JSON.stringify(proposal(), null, 2));
    break;
  }
  case 'write': {
    const p = proposal();
    if (p.errors.length) fail(2, `Chưa ghi: bản đề xuất còn lỗi:\n${formatErrors(p.errors)}`);
    const written = writeConfigFile(repo, p.config);
    out(`Đã ghi ${written} (chưa commit).`);
    for (const note of p.notes) out(note);
    break;
  }
  default:
    fail(2, `Lệnh-con lạ "${command}". Dùng: show | detect | propose | write.`);
}
