// Bộ kiểm cấu trúc gói: logic thuần, nhận thư mục gốc, trả danh sách vấn đề.
// Mỗi quy tắc là một tệp trong `rules/`; `checkPackage` tự nạp mọi tệp ở đó,
// nên thêm quy tắc mới không phải sửa tệp này.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

/** Thư mục gốc của chính gói. */
export const PACKAGE_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

/** Tên tệp/thư mục nằm ngoài phạm vi soát (ở mọi cấp). */
export const EXCLUDED_NAMES = new Set(['.git', '.scratch', 'node_modules', '.DS_Store']);

const RULES_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), 'rules');

/**
 * Liệt kê mọi tệp của gói (đường dẫn tương đối, dấu `/`), đã sắp xếp,
 * bỏ qua những tên trong EXCLUDED_NAMES.
 * @param {string} root
 * @returns {string[]}
 */
export function listPackageFiles(root) {
  const out = [];
  const walk = (rel) => {
    const abs = path.join(root, rel);
    for (const entry of fs.readdirSync(abs, { withFileTypes: true })) {
      if (EXCLUDED_NAMES.has(entry.name)) continue;
      const childRel = rel ? `${rel}/${entry.name}` : entry.name;
      if (entry.isDirectory()) walk(childRel);
      else if (entry.isFile()) out.push(childRel);
    }
  };
  walk('');
  return out.sort();
}

/**
 * Ngữ cảnh dùng chung cho các quy tắc: danh sách tệp + đọc tệp có bộ nhớ đệm.
 * @param {string} root
 */
export function createContext(root) {
  const absRoot = path.resolve(root);
  const files = listPackageFiles(absRoot);
  const cache = new Map();
  const buffer = (rel) => {
    if (!cache.has(rel)) cache.set(rel, fs.readFileSync(path.join(absRoot, rel)));
    return cache.get(rel);
  };
  return {
    root: absRoot,
    files,
    /** Tệp văn bản (không có byte 0 trong 8 KB đầu). */
    isText: (rel) => !buffer(rel).subarray(0, 8192).includes(0),
    /** Nội dung UTF-8, chuẩn hoá NFC để so chuỗi tiếng Việt ổn định. */
    read: (rel) => buffer(rel).toString('utf8').replace(/^﻿/, '').normalize('NFC'),
    exists: (rel) => fs.existsSync(path.join(absRoot, rel)),
  };
}

/**
 * Tách phần đầu tệp YAML (dạng đơn giản: `khoá: giá trị` ở cấp đầu,
 * giá trị nhiều dòng thụt lề hoặc danh sách `- x` được nối thành một chuỗi).
 * @param {string} text
 * @returns {{ ok: true, data: Record<string, string>, body: string } | { ok: false, error: string }}
 */
export function parseFrontmatter(text) {
  const lines = text.replace(/^﻿/, '').split(/\r?\n/);
  if (lines[0]?.trim() !== '---') return { ok: false, error: 'thiếu phần đầu tệp (dòng đầu phải là ---)' };
  const end = lines.findIndex((l, i) => i > 0 && l.trim() === '---');
  if (end === -1) return { ok: false, error: 'phần đầu tệp không có dòng --- đóng' };

  const data = {};
  let current = null;
  for (let i = 1; i < end; i++) {
    const line = lines[i];
    if (!line.trim() || /^\s*#/.test(line)) continue;
    const m = /^([A-Za-z0-9_-]+):\s*(.*)$/.exec(line);
    if (m && !/^\s/.test(line)) {
      current = m[1];
      const raw = m[2].trim();
      data[current] = /^[|>][+-]?$/.test(raw) ? '' : unquote(raw);
    } else if (current && /^\s/.test(line)) {
      const piece = line.trim().replace(/^-\s+/, '');
      data[current] = data[current] ? `${data[current]} ${piece}` : piece;
    } else {
      return { ok: false, error: `phần đầu tệp có dòng không đọc được (dòng ${i + 1})` };
    }
  }
  return { ok: true, data, body: lines.slice(end + 1).join('\n') };
}

function unquote(raw) {
  if (raw.length >= 2 && raw.startsWith('"') && raw.endsWith('"')) {
    return raw.slice(1, -1).replace(/\\"/g, '"').replace(/\\\\/g, '\\');
  }
  if (raw.length >= 2 && raw.startsWith("'") && raw.endsWith("'")) {
    return raw.slice(1, -1).replace(/''/g, "'");
  }
  return raw;
}

/**
 * Nạp mọi quy tắc trong `rules/` (sắp theo tên tệp).
 * Mỗi tệp quy tắc export: `id` (chuỗi), `description` (chuỗi), `check(ctx)` trả mảng
 * `{ file, line?, message }`.
 */
export async function loadRules() {
  const names = fs.readdirSync(RULES_DIR).filter((n) => n.endsWith('.mjs')).sort();
  const rules = [];
  for (const name of names) {
    const mod = await import(pathToFileURL(path.join(RULES_DIR, name)).href);
    if (typeof mod.id !== 'string' || typeof mod.check !== 'function') {
      throw new Error(`quy tắc ${name} phải export id và check(ctx)`);
    }
    rules.push(mod);
  }
  return rules;
}

/**
 * Chạy mọi quy tắc trên thư mục gốc.
 * @param {string} root
 * @returns {Promise<{ rule: string, file: string, line?: number, message: string }[]>}
 */
export async function checkPackage(root) {
  const ctx = createContext(root);
  const problems = [];
  for (const rule of await loadRules()) {
    for (const p of rule.check(ctx)) problems.push({ rule: rule.id, ...p });
  }
  return problems;
}

/** In danh sách vấn đề thành văn bản người đọc được. */
export function formatProblems(problems) {
  if (problems.length === 0) return 'Gói hợp lệ.';
  return problems
    .map((p) => `[${p.rule}] ${p.file}${p.line ? `:${p.line}` : ''}: ${p.message}`)
    .join('\n');
}
