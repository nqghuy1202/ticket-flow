// Hàng đợi lệnh nặng toàn máy: mỗi chỗ là một tệp khoá `cho-<i>` trong thư mục khoá dùng chung của mọi session.
// Giữ chỗ = tạo tệp chứa pid của tiến trình giữ (tạo nguyên tử bằng liên kết cứng từ tệp tạm đã ghi đủ nội dung).
// Tiến trình giữ chỗ đã chết mà không trả thì chỗ được nhận lại. Chỉ dùng Node có sẵn, không gọi mạng.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { outputTail } from '../deps/submit-check.mjs';

/** Thư mục khoá mặc định: thư mục riêng của người dùng, dùng chung mọi session trên máy. */
export const defaultLockDir = () => path.join(os.homedir(), '.ticket-flow', 'hang-doi');

/** Mã thoát riêng khi chờ quá thời hạn chờ tối đa (EX_TEMPFAIL). */
export const EXIT_WAIT_TIMEOUT = 75;
/** Mã thoát khi lệnh được truyền không chạy được (không tồn tại, không có quyền chạy). */
export const EXIT_NOT_RUNNABLE = 127;

/** Lỗi không dùng được thư mục khoá: thoát khác 0, không chạy lệnh. */
export class LockDirError extends Error {}

const POLL_MS = 100;
/** Số dòng cuối của tệp nhật ký in ra khi lệnh thoát khác 0. */
export const LOG_TAIL_LINES = 20;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const SIGNAL_NUMBERS = { SIGHUP: 1, SIGINT: 2, SIGTERM: 15 };

/** Tiến trình `pid` còn sống không (EPERM nghĩa là còn sống nhưng của người khác). */
function isAlive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    return err.code === 'EPERM';
  }
}

function readPid(file) {
  try {
    const n = Number(fs.readFileSync(file, 'utf8').trim());
    return Number.isInteger(n) && n > 0 ? n : null;
  } catch (err) {
    if (err.code === 'ENOENT') return undefined;
    throw err;
  }
}

/** Nhận lại chỗ của tiến trình đã chết: đổi tên (chỉ một bên thắng) rồi kiểm lại, thấy là chỗ còn sống thì trả về. */
function reclaimIfStale(slot, me) {
  const pid = readPid(slot);
  if (pid === undefined || (pid !== null && isAlive(pid))) return;
  const moved = `${slot}.nhan-lai.${me}`;
  try {
    fs.renameSync(slot, moved);
  } catch (err) {
    if (err.code === 'ENOENT') return;
    throw err;
  }
  const movedPid = readPid(moved);
  if (movedPid !== null && movedPid !== undefined && isAlive(movedPid)) {
    try {
      fs.linkSync(moved, slot);
    } catch {
      // chỗ đã có người khác giữ: bỏ qua
    }
  }
  fs.rmSync(moved, { force: true });
}

/** Thử giữ một chỗ: true nếu được. */
function tryTake(slot, me) {
  const tmp = `${slot}.${me}.tmp`;
  fs.writeFileSync(tmp, `${me}\n`);
  try {
    fs.linkSync(tmp, slot);
    return true;
  } catch (err) {
    if (err.code === 'EEXIST') return false;
    throw err;
  } finally {
    fs.rmSync(tmp, { force: true });
  }
}

/**
 * Chờ tới khi giữ được một trong `slots` chỗ.
 * @returns {Promise<{ ok: true, release: () => void, waitedSeconds: number } | { ok: false, reason: 'het-han' }>}
 * Ném LockDirError khi thư mục khoá không tạo hay không ghi được. `isCancelled()` đúng thì dừng chờ và trả { ok: false, reason: 'huy' }.
 */
export async function acquire({ dir, slots, timeoutSeconds = null, isCancelled = () => false }) {
  try {
    fs.mkdirSync(dir, { recursive: true });
    fs.accessSync(dir, fs.constants.W_OK);
  } catch (err) {
    throw new LockDirError(`thư mục khoá không dùng được: ${dir} (${err.code ?? err.message})`);
  }
  const me = process.pid;
  const started = Date.now();
  for (;;) {
    for (let i = 0; i < slots; i++) {
      const slot = path.join(dir, `cho-${i}`);
      try {
        reclaimIfStale(slot, me);
        if (tryTake(slot, me)) {
          const release = () => {
            if (readPid(slot) === me) fs.rmSync(slot, { force: true });
          };
          const waitedMs = Date.now() - started;
          return { ok: true, release, waitedSeconds: waitedMs > POLL_MS ? Math.ceil(waitedMs / 1000) : 0 };
        }
      } catch (err) {
        throw new LockDirError(`thư mục khoá không dùng được: ${dir} (${err.code ?? err.message})`);
      }
    }
    if (isCancelled()) return { ok: false, reason: 'huy' };
    if (timeoutSeconds !== null && Date.now() - started >= timeoutSeconds * 1000) return { ok: false, reason: 'het-han' };
    await sleep(POLL_MS);
  }
}

/**
 * Chạy `command` (không qua shell, tham số nguyên văn) khi có chỗ; chuyển nguyên đầu ra; luôn trả chỗ.
 * `onWaited(giây)` (nếu có) được gọi một lần ngay khi nhận được chỗ, trước khi chạy lệnh.
 * @returns {Promise<number>} mã thoát của công cụ
 */
export async function runQueued({ dir, slots, command, timeoutSeconds = null, stderr = process.stderr, stdout = process.stdout, onWaited = null, logFile = null }) {
  let cancelledBy = null;
  let child = null;
  const onSignal = (sig) => {
    cancelledBy = sig;
    if (child) child.kill(sig);
  };
  const sigs = Object.keys(SIGNAL_NUMBERS);
  for (const s of sigs) process.on(s, onSignal);
  let lease = null;
  const releaseNow = () => lease?.release();
  process.on('exit', releaseNow);
  try {
    let got;
    try {
      got = await acquire({ dir, slots, timeoutSeconds, isCancelled: () => cancelledBy !== null });
    } catch (err) {
      if (!(err instanceof LockDirError)) throw err;
      stderr.write(`Lỗi: ${err.message}\n`);
      return 1;
    }
    if (!got.ok) {
      if (got.reason === 'het-han') {
        stderr.write(`Hết thời hạn chờ ${timeoutSeconds} giây trong hàng đợi (${dir}), không chạy lệnh ${command[0]}.\n`);
        return EXIT_WAIT_TIMEOUT;
      }
      return 128 + SIGNAL_NUMBERS[cancelledBy];
    }
    lease = got;
    stderr.write(`Đã chờ trong hàng đợi: ${got.waitedSeconds} giây\n`);
    // Ghi số giây chờ ra ngoài (vd vào mốc lô); lỗi khi ghi chỉ báo, không chặn lệnh nặng.
    if (onWaited) {
      try {
        onWaited(got.waitedSeconds);
      } catch (err) {
        stderr.write(`Lỗi: không ghi được thời gian chờ hàng đợi: ${err.message}\n`);
      }
    }
    // Có logFile: đầu ra chuẩn và đầu ra lỗi của lệnh ghi thẳng vào tệp (không qua bộ nhớ), tạo tệp ngay cả khi lệnh không chạy được.
    let logFd = null;
    if (logFile !== null) {
      try {
        logFd = fs.openSync(logFile, 'w');
      } catch (err) {
        stderr.write(`Lỗi: không mở được tệp nhật ký ${logFile}: ${err.code ?? err.message}\n`);
        return 1;
      }
    }
    const ranFrom = Date.now();
    const result = await new Promise((resolve) => {
      child = spawn(command[0], command.slice(1), { stdio: logFd === null ? 'inherit' : ['inherit', logFd, logFd], shell: false });
      child.on('error', (err) => {
        stderr.write(`Lỗi: không chạy được lệnh ${command[0]}: ${err.code ?? err.message}\n`);
        resolve({ code: EXIT_NOT_RUNNABLE });
      });
      child.on('close', (code, signal) => resolve({ code, signal }));
      if (cancelledBy) child.kill(cancelledBy);
    });
    if (logFd !== null) fs.closeSync(logFd);
    lease.release();
    lease = null;
    const exitCode = result.signal ? 128 + (os.constants.signals[result.signal] ?? 0) : (result.code ?? 1);
    if (logFile !== null && exitCode !== EXIT_NOT_RUNNABLE) {
      if (exitCode === 0) {
        stdout.write(`xanh ${Math.round((Date.now() - ranFrom) / 1000)} giây, nhật ký ${logFile}\n`);
      } else {
        const tail = outputTail(fs.readFileSync(logFile, 'utf8'), LOG_TAIL_LINES, Infinity);
        stdout.write(`${tail === '' ? '' : `${tail}\n`}đỏ: mã thoát ${exitCode}, nhật ký đầy đủ ${logFile}\n`);
      }
    }
    return exitCode;
  } finally {
    releaseNow();
    process.off('exit', releaseNow);
    for (const s of sigs) process.off(s, onSignal);
  }
}
