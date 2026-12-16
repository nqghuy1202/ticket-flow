// Lượt kiểm đầy đủ của làn: lập danh sách lệnh và chạy qua hàng đợi lệnh nặng chung của máy.
// Lệnh chạy bằng danh sách tham số (`splitCommand`), không qua shell; đầu ra vào tệp nhật ký riêng của từng lệnh.
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { splitCommand } from '../deps/submit-check.mjs';
import { acquire } from '../queue/hang-doi.mjs';

/** Danh sách lệnh kiểm: `fullCheckCommands`, trống thì `testCommand`, cộng các lệnh `repo.hookChecks` chưa có; bỏ trùng, giữ thứ tự. */
export function buildCommands(config) {
  const full = Array.isArray(config.fullCheckCommands) ? config.fullCheckCommands : [];
  const base = full.length ? full : typeof config.testCommand === 'string' && config.testCommand.trim() !== '' ? [config.testCommand] : [];
  const hooks = Array.isArray(config.repo?.hookChecks) ? config.repo.hookChecks : [];
  const seen = new Set();
  const list = [];
  for (const c of [...base, ...hooks]) {
    const cmd = String(c).trim();
    if (cmd === '' || seen.has(cmd)) continue;
    seen.add(cmd);
    list.push(cmd);
  }
  return list;
}

/** Chạy một lệnh, đầu ra vào `logFile`. Không bao giờ ném: lệnh không chạy được cũng là kết quả đỏ nêu tên lệnh. */
function runOne(command, cwd, logFile) {
  return new Promise((resolve) => {
    const argv = splitCommand(command);
    if (argv === null || argv.length === 0) {
      const reason = argv === null ? 'nháy không đóng' : 'lệnh rỗng';
      fs.writeFileSync(logFile, `Lỗi: lệnh không đọc được (${reason}): ${command}\n`);
      resolve({ lenh: command, ketQua: 'do', ma: null, ly: `lệnh không đọc được (${reason})`, nhatKy: logFile });
      return;
    }
    const fd = fs.openSync(logFile, 'w');
    let settled = false;
    const finish = (r) => {
      if (settled) return;
      settled = true;
      fs.closeSync(fd);
      resolve({ lenh: command, nhatKy: logFile, ...r });
    };
    let child;
    try {
      child = spawn(argv[0], argv.slice(1), { cwd, stdio: ['ignore', fd, fd], shell: false });
    } catch (err) {
      finish({ ketQua: 'do', ma: null, ly: `không chạy được (${err.code ?? err.message})` });
      return;
    }
    child.on('error', (err) => finish({ ketQua: 'do', ma: null, ly: `không chạy được (${err.code ?? err.message})` }));
    child.on('close', (code, signal) => {
      if (signal) finish({ ketQua: 'do', ma: null, ly: `bị dừng bởi tín hiệu ${signal}` });
      else finish({ ketQua: code === 0 ? 'xanh' : 'do', ma: code, ly: null });
    });
  });
}

/**
 * Chạy các lệnh trong cùng một chỗ của hàng đợi. Lần lượt: dừng ở lệnh đỏ đầu tiên. Cùng lúc: chạy hết, báo mọi lệnh đỏ.
 * @returns {Promise<{ hetHan: true } | { hetHan: false, ketQua: 'xanh'|'do', lenh: object[], waitedSeconds: number }>}
 * Ném LockDirError khi thư mục khoá không dùng được. `xanh` chỉ khi đủ mọi lệnh đã chạy và đều xanh.
 */
export async function runChecks({ commands, cwd, parallel, lockDir, slots, timeoutSeconds, logDir, prefix }) {
  const got = await acquire({ dir: lockDir, slots, timeoutSeconds });
  if (!got.ok) return { hetHan: true };
  try {
    const logOf = (i) => path.join(logDir, `${prefix}-${i + 1}.log`);
    let lenh;
    if (parallel) lenh = await Promise.all(commands.map((c, i) => runOne(c, cwd, logOf(i))));
    else {
      lenh = [];
      for (let i = 0; i < commands.length; i += 1) {
        const r = await runOne(commands[i], cwd, logOf(i));
        lenh.push(r);
        if (r.ketQua !== 'xanh') break;
      }
    }
    const green = lenh.length === commands.length && lenh.every((r) => r.ketQua === 'xanh');
    return { hetHan: false, ketQua: green ? 'xanh' : 'do', lenh, waitedSeconds: got.waitedSeconds };
  } finally {
    got.release();
  }
}
