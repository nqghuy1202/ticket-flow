// Bảng cấu hình trong trang hướng dẫn nêu năm trường mới, khớp mặc định của cấu hình.
import test from 'node:test';
import assert from 'node:assert/strict';
import { PACKAGE_ROOT, createContext } from '../lib/check/index.mjs';
import { DEFAULTS } from '../lib/config/index.mjs';

const guide = createContext(PACKAGE_ROOT).read('docs/huong-dan.md');
const row = (field) => guide.split('\n').find((l) => l.startsWith('|') && l.includes(`\`${field}\``));

test('trang hướng dẫn có hàng cho từng trường mới, mặc định khớp cấu hình', () => {
  assert.match(row('maxCriteria'), new RegExp(`\\| ${DEFAULTS.maxCriteria} \\|$`));
  assert.match(row('repo.webUi'), new RegExp(`\`${DEFAULTS.repo.webUi}\`, \`${DEFAULTS.repo.astryx}\` \\|$`));
  assert.ok(row('repo.astryx'));
  assert.equal(DEFAULTS.repo.docCouplingRule, '');
  assert.match(row('repo.docCouplingRule'), /\| trống \|$/);
  assert.equal(JSON.stringify(DEFAULTS.repo.hookChecks), '[]');
  assert.match(row('repo.hookChecks'), /\| `\[\]` \|$/);
});
