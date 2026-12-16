// Thân các lệnh-con chạy làn của `bin/tf-lan.mjs`: xong-moc, cho, ghi-review, kiem-day-du, xong.
// Mỗi lệnh là { options, run(ctx) } với ctx = { dir, feature, values, gio, toolPath }; run trả { exitCode, json, text }.
// Mã thoát: 0 được, 1 từ chối vì điều kiện chưa đạt, 2 gọi sai hoặc dữ liệu hỏng (ném UsageError), 75 hết hạn chờ.
// Mọi trạng thái đọc lại từ nhật ký ở mỗi lần gọi nên phiên bị ngắt thì gọi lại lệnh là đi tiếp đúng chỗ.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { dirtyLines, headCommit, isAncestor, newCommitCount } from '../deps/ticket-submit.mjs';
import { outputTail } from '../deps/submit-check.mjs';
import { defaultLockDir, EXIT_WAIT_TIMEOUT, LockDirError } from '../queue/hang-doi.mjs';
import {
  failedCommits,
  isStopped,
  milestoneApproved,
  missingForDone,
  nextWaitEvent,
  openFindings,
  recordedMilestones,
  reviewAfter,
  reviewsOf,
  shouldReportTarget,
  STOP_TEXT,
} from './dieu-kien.mjs';
import { buildCommands, runChecks } from './kiem.mjs';
import { UsageError } from './loi.mjs';
import { approvalOf, loadConfig, readPage, repoRoot } from './lenh-mo.mjs';
import { parsePage, sizeOfWork } from './trang.mjs';
import { appendEvent, foldEvents, measure, readLog, targetSecondsFor } from './trang-thai.mjs';

const ok = (text, json = {}) => ({ exitCode: 0, json: { ok: true, ...json, text }, text });
const refuse = (text, json = {}) => ({ exitCode: 1, json: { ok: false, ...json, text }, text });
const timeout = (text, json = {}) => ({ exitCode: EXIT_WAIT_TIMEOUT, json: { ok: false, timeout: true, ...json, text }, text });

const MILESTONE_RE = /^M\d+$/;
const COMMIT_RE = /^[0-9a-f]{7,40}$/;
const MAX_FINDING_CHARS = 20000;
const POLL_MS = 500;
const DEFAULT_WAIT_SECONDS = 540;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const minutes = (seconds) => `${Number((seconds / 60).toFixed(1))} phút`;
const GIT_OPTIONS = { 'checkout-chinh': { type: 'string' } };

/** Đồng hồ của lệnh: giờ truyền vào cộng thời gian đã trôi thật kể từ lúc bắt đầu lệnh (lệnh chờ lâu vẫn ghi giờ đúng thứ tự). */
function clockFrom(gio) {
  const started = Date.now();
  return () => gio + Math.floor((Date.now() - started) / 1000);
}

function waitSeconds(values) {
  const raw = values['cho-toi-da'];
  if (raw === undefined) return DEFAULT_WAIT_SECONDS;
  if (!/^\d+$/.test(raw)) throw new UsageError(`--cho-toi-da phải là số nguyên giây từ 0 trở lên: ${raw}`);
  return Number(raw);
}

function milestoneCode(values) {
  const code = values.moc;
  if (typeof code !== 'string' || !MILESTONE_RE.test(code)) throw new UsageError('thiếu --moc <mã mốc> đúng dạng M<số>, vd M1');
  return code;
}

/** Ngữ cảnh chung: trang, nhật ký, trạng thái, cấu hình. Lỗi cấu hình hay trang hỏng ném UsageError. */
function loadLane(dir, values) {
  const text = readPage(dir);
  const page = parsePage(text);
  const events = readLog(dir);
  const state = foldEvents(events);
  const config = loadConfig(repoRoot(dir, values));
  return { text, page, events, state, config, codes: page.milestones.map((m) => m.code) };
}

/** Làn đã duyệt, trang không đổi và worktree đã mở; nếu không thì trả câu từ chối. */
function laneProblem({ text, page, state }) {
  if (!page.ok) return `trang duyệt sai (${page.errors.length} lỗi): chạy \`kiem\``;
  const approval = approvalOf(text, state);
  if (approval === 'chua-duyet') return 'trang chưa duyệt: chạy `duyet` trước';
  if (approval === 'da-doi') return 'trang đã đổi sau khi duyệt: duyệt lại bằng `duyet`';
  if (!state.daMo || !state.worktree) return 'làn chưa mở worktree: chạy `nhan` trước';
  if (!fs.existsSync(state.worktree)) return `worktree của làn không còn: ${state.worktree}`;
  return null;
}

/** Git cục bộ, tham số dạng danh sách. Trả chuỗi đầu ra hoặc null khi git lỗi. */
function gitOut(cwd, args) {
  try {
    return execFileSync('git', ['-C', cwd, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch {
    return null;
  }
}

/** Commit `ref` (đã qua mẫu) thuộc nhánh của làn: có trong lịch sử HEAD của worktree và không nằm sẵn trong nhánh đích. Trả { commit } hoặc { error }. */
function laneCommit(worktree, targetBranch, ref) {
  if (!COMMIT_RE.test(ref)) return { error: `commit không đúng dạng (7 đến 40 ký tự thập lục phân thường): ${ref}` };
  const full = gitOut(worktree, ['rev-parse', '--verify', '--quiet', `${ref}^{commit}`]);
  if (!full) return { error: `không có commit ${ref} trong worktree của làn` };
  const inLane = isAncestor(worktree, full, 'HEAD');
  if (!inLane.ok || !inLane.yes) return { error: `commit ${ref} không thuộc nhánh của làn` };
  const inTarget = isAncestor(worktree, full, targetBranch);
  if (inTarget.ok && inTarget.yes) return { error: `commit ${ref} đã có sẵn ở nhánh đích ${targetBranch}, không thuộc phần làm của làn` };
  return { commit: full };
}

const findingLines = (findings) => findings.map((f) => `- [${f.moc}${f.commit ? ` @${f.commit.slice(0, 7)}` : ''}] ${f.phatHien.trim().replace(/\n+/g, '\n  ')}`);
const findingsText = (findings) => (findings.length ? `Phát hiện review chưa xử lý (${findings.length}):\n${findingLines(findings).join('\n')}` : 'Phát hiện review chưa xử lý: 0');

function stoppedRefusal(events, config) {
  return refuse(STOP_TEXT(events, config.maxFixAttempts), { stopped: true, failures: failedCommits(events).length });
}

export const COMMANDS = {
  'xong-moc': {
    summary: 'agent báo xong một mốc sau khi commit; mốc nhạy cảm thì chờ kết luận review của mốc đó',
    options: { ...GIT_OPTIONS, moc: { type: 'string' }, 'cho-toi-da': { type: 'string' } },
    async run({ dir, values, gio }) {
      const code = milestoneCode(values);
      const maxWait = waitSeconds(values);
      const lane = loadLane(dir, values);
      const problem = laneProblem(lane);
      if (problem) return refuse(`Không ghi mốc ${code}: ${problem}.`);
      const { page, events, codes, config, state } = lane;
      if (!codes.includes(code)) return refuse(`Không ghi mốc ${code}: trang không có mốc này (các mốc: ${codes.join(', ')}).`);
      const worktree = state.worktree;
      const dirty = dirtyLines(worktree);
      if (!dirty.ok) return refuse(`Không ghi mốc ${code}: ${dirty.error}`);
      if (dirty.lines.length) return refuse(`Không ghi mốc ${code}: worktree còn ${dirty.lines.length} tệp thay đổi chưa commit (${dirty.lines.slice(0, 5).join('; ')}). Commit rồi gọi lại.`);
      const head = headCommit(worktree);
      if (!head.ok) return refuse(`Không ghi mốc ${code}: ${head.error}`);

      const recorded = recordedMilestones(events);
      const rec = recorded.get(code);
      let recIdx;
      let wrote = false;
      const now = clockFrom(gio);

      if (rec && rec.commit === head.commit) recIdx = rec.idx;
      else {
        if (rec) {
          // Báo lại sau khi sửa theo phát hiện: chỉ khi là mốc xong gần nhất và lượt đọc gần nhất của nó trượt.
          const latest = [...recorded.entries()].sort((a, b) => b[1].idx - a[1].idx)[0][0];
          const last = reviewsOf(events).filter((r) => r.moc === code && r.idx > rec.idx).at(-1);
          if (latest !== code) return refuse(`Không ghi mốc ${code}: mốc đã xong ở commit ${rec.commit.slice(0, 7)} và đã báo mốc sau (sai thứ tự).`);
          if (!last || last.ketLuan !== 'truot') return refuse(`Không ghi mốc ${code}: mốc đã xong ở commit ${rec.commit.slice(0, 7)}, không có phát hiện trượt cần sửa; chưa có commit mới nào để báo lại.`);
          const fresh = newCommitCount(worktree, rec.commit, head.commit);
          if (!fresh.ok || fresh.count < 1) return refuse(`Không ghi mốc ${code}: chưa có commit mới từ lần báo trước (${rec.commit.slice(0, 7)}). Sửa phát hiện, commit rồi gọi lại.`);
        } else {
          const expected = codes.find((c) => !recorded.has(c));
          if (code !== expected) return refuse(`Không ghi mốc ${code}: sai thứ tự, mốc cần báo tiếp theo là ${expected}.`);
          const prevIdx = codes.indexOf(code) - 1;
          for (let i = 0; i <= prevIdx; i += 1) {
            if (page.milestones[i].sensitive && !milestoneApproved(events, codes[i])) {
              return refuse(`Không ghi mốc ${code}: mốc nhạy cảm ${codes[i]} chưa có lượt đọc đạt của reviewer.`);
            }
          }
          const base = prevIdx >= 0 ? recorded.get(codes[prevIdx]).commit : config.targetBranch;
          const fresh = newCommitCount(worktree, base, head.commit);
          if (!fresh.ok) return refuse(`Không ghi mốc ${code}: ${fresh.error}`);
          if (fresh.count < 1) return refuse(`Không ghi mốc ${code}: chưa có commit mới từ ${prevIdx >= 0 ? `mốc ${codes[prevIdx]}` : `nhánh đích ${base}`}.`);
        }
        appendEvent(dir, { gio: now(), loai: 'xong-moc', ma: code, commit: head.commit });
        wrote = true;
        recIdx = readLog(dir).length - 1;
        const after = recordedMilestones(readLog(dir));
        if (codes.every((c) => after.has(c)) && !readLog(dir).some((e) => e.loai === 'het-moc')) appendEvent(dir, { gio: now(), loai: 'het-moc' });
      }

      const sensitive = page.milestones.find((m) => m.code === code).sensitive;
      const findings = openFindings(readLog(dir));
      const head7 = head.commit.slice(0, 7);
      const lines = [wrote ? `Đã ghi mốc ${code} ở commit ${head7}.` : `Mốc ${code} đã ghi ở đúng commit ${head7}: không ghi lần hai.`, findingsText(findings)];
      const base = { moc: code, commit: head.commit, wrote, findings };
      if (!sensitive) return ok(lines.join('\n'), { ...base, review: null });

      const started = Date.now();
      let review = reviewAfter(readLog(dir), code, recIdx);
      while (!review && Date.now() - started < maxWait * 1000) {
        await sleep(POLL_MS);
        review = reviewAfter(readLog(dir), code, recIdx);
      }
      if (!review) return timeout([...lines, `Mốc ${code} nhạy cảm, chưa có kết luận review sau ${maxWait} giây: gọi lại lệnh này để chờ tiếp (không ghi mốc lần hai).`].join('\n'), { ...base, review: null });
      if (review.ketLuan === 'dat') return ok([...lines, `Review mốc ${code}: đạt.`].join('\n'), { ...base, review: 'dat' });
      const own = [{ moc: review.moc, commit: review.commit, phatHien: review.phatHien }];
      return refuse([...lines, `Review mốc ${code}: trượt. Sửa, commit rồi gọi lại \`xong-moc --moc ${code}\`.`, ...findingLines(own)].join('\n'), { ...base, review: 'truot', findings: own });
    },
  },

  cho: {
    summary: 'chờ sự kiện kế tiếp cho phiên chính: xong mốc, agent hỏi, chạm đích, xong hết mốc',
    options: { ...GIT_OPTIONS, sau: { type: 'string' }, 'cho-toi-da': { type: 'string' } },
    async run({ dir, values, gio }) {
      let after = 0;
      if (values.sau !== undefined) {
        if (!/^\d+$/.test(values.sau)) throw new UsageError(`--sau phải là số thứ tự sự kiện (số nguyên từ 0 trở lên): ${values.sau}`);
        after = Number(values.sau);
      }
      const maxWait = waitSeconds(values);
      const lane = loadLane(dir, values);
      if (lane.state.batDau === null) return refuse('Làn chưa duyệt: chạy `duyet` trước.');
      const now = clockFrom(gio);
      const started = Date.now();
      const size = sizeOfWork(lane.codes.length);
      const target = targetSecondsFor(size, lane.config);
      for (;;) {
        let events = readLog(dir);
        const state = foldEvents(events);
        let hit = nextWaitEvent(events, after);
        if (!hit) {
          const m = measure(state, now(), target ?? 0);
          if (shouldReportTarget({ events, state, used: m.usedSeconds, target })) {
            const rec = recordedMilestones(events);
            const done = lane.codes.filter((c) => rec.has(c));
            const rest = lane.codes.filter((c) => !rec.has(c));
            appendEvent(dir, { gio: now(), loai: 'cham-dich', xong: done, conLai: rest });
            events = readLog(dir);
            hit = nextWaitEvent(events, after);
          }
        }
        if (hit) return ok(describeEvent(hit.event), { soThuTu: hit.seq, suKien: hit.event });
        if (Date.now() - started >= maxWait * 1000) return timeout(`Chưa có sự kiện mới sau số thứ tự ${after} (chờ ${maxWait} giây): gọi lại \`cho --sau ${after}\`.`, { soThuTu: after });
        await sleep(POLL_MS);
      }
    },
  },

  'ghi-review': {
    summary: 'ghi một lượt đọc của reviewer cho một mốc hoặc kết luận cuối',
    options: { ...GIT_OPTIONS, moc: { type: 'string' }, commit: { type: 'string' }, 'ket-luan': { type: 'string' }, 'phat-hien': { type: 'string' } },
    run({ dir, values, gio }) {
      const target = values.moc;
      if (target !== 'cuoi' && (typeof target !== 'string' || !MILESTONE_RE.test(target))) throw new UsageError('thiếu --moc <mã mốc M<số>|cuoi>');
      if (typeof values.commit !== 'string' || !COMMIT_RE.test(values.commit)) throw new UsageError('thiếu --commit <mã commit> (7 đến 40 ký tự thập lục phân thường)');
      if (values['ket-luan'] !== 'dat' && values['ket-luan'] !== 'truot') throw new UsageError('thiếu --ket-luan dat|truot');
      const verdict = values['ket-luan'];
      const lane = loadLane(dir, values);
      const problem = laneProblem(lane);
      if (problem) return refuse(`Không ghi lượt đọc: ${problem}.`);
      const { events, codes, config, state } = lane;
      if (target !== 'cuoi' && !codes.includes(target)) return refuse(`Không ghi lượt đọc: trang không có mốc ${target}.`);
      if (target !== 'cuoi' && !recordedMilestones(events).has(target)) return refuse(`Không ghi lượt đọc: mốc ${target} chưa được báo xong.`);

      let findings = '';
      if (verdict === 'truot') {
        if (values['phat-hien'] === undefined) return refuse('Không ghi lượt đọc: lượt trượt phải có --phat-hien <tệp> nêu phát hiện.');
        const file = path.resolve(values['phat-hien']);
        if (!fs.existsSync(file) || !fs.statSync(file).isFile()) return refuse(`Không ghi lượt đọc: không có tệp phát hiện ${file}.`);
        findings = fs.readFileSync(file, 'utf8');
        if (findings.trim() === '') return refuse(`Không ghi lượt đọc: tệp phát hiện ${file} rỗng; lượt trượt phải nêu phát hiện.`);
        if (findings.length > MAX_FINDING_CHARS) findings = `${findings.slice(0, MAX_FINDING_CHARS)}\n… (cắt bớt)`;
      }
      const resolved = laneCommit(state.worktree, config.targetBranch, values.commit);
      if (resolved.error) return refuse(`Không ghi lượt đọc: ${resolved.error}.`);

      const event = { gio: clockFrom(gio)(), loai: 'review', moc: target, commit: resolved.commit, ketLuan: verdict };
      if (verdict === 'truot') event.phatHien = findings;
      appendEvent(dir, event);
      const after = readLog(dir);
      const text = [`Đã ghi lượt đọc ${verdict === 'dat' ? 'đạt' : 'trượt'} cho ${target === 'cuoi' ? 'kết luận cuối' : `mốc ${target}`} ở commit ${resolved.commit.slice(0, 7)}.`];
      if (isStopped(after, config.maxFixAttempts)) text.push(STOP_TEXT(after, config.maxFixAttempts));
      return ok(text.join('\n'), { moc: target, commit: resolved.commit, ketLuan: verdict, stopped: isStopped(after, config.maxFixAttempts) });
    },
  },

  'kiem-day-du': {
    summary: 'chạy mọi lệnh kiểm trong worktree qua hàng đợi lệnh nặng chung, ghi kết quả gắn với commit',
    options: { ...GIT_OPTIONS, 'thu-muc-khoa': { type: 'string' }, 'cho-toi-da': { type: 'string' } },
    async run({ dir, values, gio }) {
      const maxWaitRaw = values['cho-toi-da'];
      const queueWait = maxWaitRaw === undefined ? null : waitSeconds(values);
      const lane = loadLane(dir, values);
      const problem = laneProblem(lane);
      if (problem) return refuse(`Không kiểm: ${problem}.`);
      const { events, config, state } = lane;
      if (isStopped(events, config.maxFixAttempts)) return stoppedRefusal(events, config);
      const commands = buildCommands(config);
      if (commands.length === 0) return refuse('Repo không có lệnh kiểm nào (fullCheckCommands, testCommand, repo.hookChecks đều trống): không có gì để kiểm, không ghi kết quả.');
      const worktree = state.worktree;
      const before = checkpoint(worktree);
      if (!before.ok) return refuse(`Không kiểm: ${before.error}`);
      if (before.dirty > 0) return refuse(`Không kiểm: worktree còn ${before.dirty} tệp thay đổi chưa commit; commit trước.`);

      const lockDir = values['thu-muc-khoa'] !== undefined ? path.resolve(values['thu-muc-khoa']) : defaultLockDir();
      let result;
      try {
        result = await runChecks({
          commands,
          cwd: worktree,
          parallel: config.laneParallelChecks === true,
          lockDir,
          slots: config.heavySlots,
          timeoutSeconds: queueWait,
          logDir: dir,
          prefix: `mot-lan.kiem-${before.commit.slice(0, 7)}-${gio}`,
        });
      } catch (err) {
        if (err instanceof LockDirError) return refuse(`Không kiểm: ${err.message}`);
        throw err;
      }
      if (result.hetHan) return timeout(`Hết thời hạn chờ ${queueWait} giây trong hàng đợi lệnh nặng, chưa chạy lệnh nào: gọi lại.`);

      const after = checkpoint(worktree);
      if (!after.ok) return refuse(`Kết quả lượt kiểm không có hiệu lực: ${after.error}`);
      if (after.commit !== before.commit) return refuse(`Kết quả lượt kiểm không có hiệu lực: có commit mới trong lúc kiểm (${before.commit.slice(0, 7)} thành ${after.commit.slice(0, 7)}). Không ghi; kiểm lại.`);
      if (after.dirty > 0) return refuse(`Kết quả lượt kiểm không có hiệu lực: worktree thành ${after.dirty} tệp thay đổi chưa commit trong lúc kiểm. Không ghi; kiểm lại.`);

      const lenh = result.lenh.map((r) => ({ lenh: r.lenh, ketQua: r.ketQua, ma: r.ma, ...(r.ly ? { ly: r.ly } : {}), nhatKy: r.nhatKy }));
      appendEvent(dir, { gio: clockFrom(gio)(), loai: 'kiem', commit: before.commit, ketQua: result.ketQua, lenh });
      const latest = readLog(dir);
      const lines = [`Lượt kiểm ${result.ketQua === 'xanh' ? 'xanh' : 'ĐỎ'} ở commit ${before.commit.slice(0, 7)} (${result.lenh.length}/${commands.length} lệnh chạy, ${config.laneParallelChecks ? 'cùng lúc' : 'lần lượt'}):`];
      for (const r of result.lenh) {
        lines.push(`- ${r.ketQua === 'xanh' ? 'xanh' : 'đỏ'}: ${r.lenh}${r.ly ? ` (${r.ly})` : r.ketQua === 'do' ? ` (mã thoát ${r.ma})` : ''}; nhật ký ${r.nhatKy}`);
        if (r.ketQua !== 'xanh') {
          const tail = outputTail(fs.readFileSync(r.nhatKy, 'utf8'), 10);
          if (tail) lines.push(...tail.split('\n').map((l) => `    ${l}`));
        }
      }
      const notRun = commands.slice(result.lenh.length);
      if (notRun.length) lines.push(`Chưa chạy (dừng ở lệnh đỏ đầu tiên): ${notRun.join('; ')}`);
      const stopped = isStopped(latest, config.maxFixAttempts);
      if (stopped) lines.push(STOP_TEXT(latest, config.maxFixAttempts));
      const json = { commit: before.commit, ketQua: result.ketQua, lenh, notRun, stopped };
      return result.ketQua === 'xanh' ? ok(lines.join('\n'), json) : refuse(lines.join('\n'), json);
    },
  },

  xong: {
    summary: 'ghi xong khi đủ: mọi mốc xong, worktree sạch, lượt kiểm xanh và kết luận cuối đạt trên đúng commit hiện tại',
    options: { ...GIT_OPTIONS },
    run({ dir, values, gio }) {
      const lane = loadLane(dir, values);
      const problem = laneProblem(lane);
      if (problem) return refuse(`Chưa xong: ${problem}.`);
      const { events, config, state, codes } = lane;
      if (state.xong !== null) return ok(`Làn đã xong từ trước (ở giờ ${state.xong}): không ghi lại.`, { already: true });
      if (isStopped(events, config.maxFixAttempts)) return stoppedRefusal(events, config);
      const cp = checkpoint(state.worktree);
      if (!cp.ok) return refuse(`Chưa xong: ${cp.error}`);
      const missing = missingForDone({ events, codes, head: cp.commit, dirtyCount: cp.dirty });
      if (missing.length) return refuse(`Chưa xong, còn thiếu ${missing.length} điều trên commit ${cp.commit.slice(0, 7)}:\n${missing.map((m) => `- ${m}`).join('\n')}`, { missing });
      const at = clockFrom(gio)();
      appendEvent(dir, { gio: at, loai: 'xong', commit: cp.commit });
      const target = targetSecondsFor(sizeOfWork(codes.length), config);
      const m = measure(foldEvents(readLog(dir)), at, target ?? 0);
      const verdict = target === null ? 'không có đích' : m.withinTarget ? `đạt đích ${minutes(target)}` : `trượt đích ${minutes(target)}`;
      return ok(`Làn xong ở commit ${cp.commit.slice(0, 7)}: ${minutes(m.usedSeconds)} (chờ người dùng ${minutes(m.waitSeconds)} đã trừ), ${verdict}.`, {
        commit: cp.commit,
        usedSeconds: m.usedSeconds,
        waitSeconds: m.waitSeconds,
        targetSeconds: target,
        withinTarget: target === null ? null : m.withinTarget,
      });
    },
  },
};

/** Commit đầu và số tệp bẩn của worktree. */
function checkpoint(worktree) {
  const head = headCommit(worktree);
  if (!head.ok) return { ok: false, error: head.error };
  const dirty = dirtyLines(worktree);
  if (!dirty.ok) return { ok: false, error: dirty.error };
  return { ok: true, commit: head.commit, dirty: dirty.lines.length };
}

function describeEvent(e) {
  if (e.loai === 'xong-moc') return `Xong mốc ${e.ma} ở commit ${String(e.commit).slice(0, 7)}.`;
  if (e.loai === 'hoi') return `Agent hỏi: ${e.cau}`;
  if (e.loai === 'het-moc') return 'Xong hết mốc: chờ lượt kiểm đầy đủ và kết luận cuối.';
  if (e.loai === 'xong') return 'Làn đã xong.';
  const done = e.xong ?? [];
  const rest = e.conLai ?? [];
  return `Chạm đích thời gian mà chưa xong: ${done.length} mốc xong (${done.join(', ') || 'không'}), ${rest.length} mốc còn lại (${rest.join(', ') || 'không'}). Làn làm tiếp.`;
}
