#!/usr/bin/env node
const { execFileSync } = require('child_process');

const CODE_FILE = /\.(js|mjs|cjs|json|html|css)$/;

const staged = execFileSync('git', ['diff', '--cached', '--name-only', '--diff-filter=ACMR'], {
  encoding: 'utf8',
})
  .split('\n')
  .filter(Boolean);

const hasCodeChange = staged.some((file) => CODE_FILE.test(file));

if (!hasCodeChange) {
  console.log('仅更新了图片或文档，跳过单元测试');
  process.exit(0);
}

try {
  execFileSync('npm', ['test'], { stdio: 'inherit' });
} catch (error) {
  process.exit(error.status || 1);
}
