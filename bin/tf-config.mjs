#!/usr/bin/env node
// Lệnh dòng lệnh mỏng cho cấu hình ticket-flow của một repo.
//
//   tf-config [show] [--json] [--repo <thư-mục>]      in cấu hình hiệu lực (đã điền mặc định)
//   tf-config detect [--repo <thư-mục>]               in những gì dò được từ repo (JSON)
//   tf-config propose [--set khoá=giá-trị]... [--repo] in bản đề xuất (JSON, có `uncertain`: trường dò không chắc, cần hỏi;
//                                                      `downgrades`: mức suy luận chặng thực hiện cũ cao hơn mặc định, cần hỏi có hạ không), không ghi
//   tf-config write [--set khoá=giá-trị]... [--repo]   ghi đúng bản đề xuất đó (chỉ sau khi người dùng duyệt)
//
//   tf-config cong-nhe [--ghi | --go] [--json] [--repo] soạn bản sửa hook cho cổng commit nhẹ: xem (mặc định, không ghi),
//                                                      --ghi (ghi bản sửa, kiểm cú pháp), --go (trả hook về nội dung trước khi sửa)
//
// Mã thoát: 0 được; 1 repo chưa có cấu hình (show); 2 cấu hình hoặc tham số sai (cong-nhe: hook hỏng cú pháp sau khi ghi, đã ghi lại như cũ);
// 3 cong-nhe từ chối, không ghi gì.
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
import { detectHookChecks, detectRepo } from '../lib/config/detect.mjs';
import { readConfigFile, runHookGate, snapshotRepo, writeConfigFile } from '../lib/config/disk.mjs';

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
      ghi: { type: 'boolean', default: false },
      go: { type: 'boolean', default: false },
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
  case 'cong-nhe': {
    if (args.values.ghi && args.values.go) fail(2, '--ghi và --go không dùng cùng nhau.');
    const mode = args.values.ghi ? 'ghi' : args.values.go ? 'go' : 'xem';
    const { raw } = readExisting();
    const snap = snapshotRepo(repo);
    // Lệnh nặng: repo.hookChecks của cấu hình đã có; chưa có cấu hình thì lấy từ kết quả dò hook.
    const configured = getPath(raw ?? {}, 'repo.hookChecks');
    const commands = Array.isArray(configured) ? configured : detectHookChecks(snap);
    const r = runHookGate(repo, { mode, commands, snap });
    if (args.values.json) {
      out(JSON.stringify({ mode, ...r }, null, 2));
    } else if (r.status === 'tu-choi') {
      process.stderr.write(`Từ chối, không ghi gì${r.file ? ` (${r.file})` : ''}:\n${r.reasons.map((x) => `- ${x}`).join('\n')}\nSửa hook bằng tay theo hướng dẫn cổng nhẹ của lệnh thiết lập.\n`);
    } else if (r.status === 'hong-cu-phap') {
      process.stderr.write(`Hook sau khi sửa hỏng cú pháp shell, đã ghi lại nội dung cũ của ${r.file}:\n${r.error}\n`);
    } else if (r.status === 'khong-co-gi-de-go') out(`Hook ${r.file} chưa được sửa: không có gì để gỡ.`);
    else if (r.status === 'da-sua-tu-truoc') out(`Hook ${r.file} đã sửa từ trước: không đổi gì.`);
    else if (r.status === 'da-go') out(`Đã gỡ ${r.removed} khối bản sửa khỏi ${r.file} (chưa commit; tệp hook là tệp của repo).`);
    else {
      out(`${r.status === 'xem' ? 'Bản sửa sẽ áp cho' : 'Đã ghi bản sửa vào'} ${r.file}${r.status === 'xem' ? ' (chế độ xem, chưa ghi gì)' : ' (chưa commit; tệp hook là tệp của repo)'}:`);
      out('Thêm ở đầu hook (sau dòng shebang nếu có):');
      for (const l of r.header) out(`  + ${l}`);
      for (const c of r.changes) {
        out(`Dòng ${c.line} (lệnh nặng: ${c.command}):`);
        out(`  trước: ${c.before}`);
        for (const l of c.after) out(`  sau:   ${l}`);
      }
    }
    if (r.code) process.exit(r.code);
    break;
  }
  default:
    fail(2, `Lệnh-con lạ "${command}". Dùng: show | detect | propose | write | cong-nhe.`);
}
