// 驗證 src/content 下的 YAML 內容，避免 CMS 投稿帶入不安全的連結或圖片路徑。
// 用法：node scripts/validate-content.mjs
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import yaml from 'js-yaml';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
// 可用 CONTENT_DIR 指定要檢查的目錄（CI 只檢查 PR 改動的檔案）
const CONTENT_DIR = process.env.CONTENT_DIR || join(ROOT, 'src/content');

const MAX_FILE_BYTES = 100 * 1024;
const MAX_STRING_LENGTH = 2000;

// 連結只允許站內路徑（/xxx）或 https 網址，擋掉 javascript: 等協定
const LINK_PATTERN = /^(\/(?!\/)[^\s"'<>]*|https:\/\/[^\s"'<>]+)$/;
// 圖片只允許 public/images/uploads 底下的檔案
const IMAGE_PATTERN = /^\/images\/uploads\/[A-Za-z0-9._-]+\.(png|jpe?g|webp|gif)$/i;
const LINK_KEYS = new Set(['link']);
const IMAGE_KEYS = new Set(['logo', 'logo_small', 'hero_image']);

const errors = [];

function listYamlFiles(dir) {
	return readdirSync(dir).flatMap((name) => {
		const full = join(dir, name);
		if (statSync(full).isDirectory()) return listYamlFiles(full);
		return /\.ya?ml$/.test(name) ? [full] : [];
	});
}

function check(value, key, file, path) {
	if (typeof value === 'string') {
		const where = `${relative(ROOT, file)} ${path}`;
		if (value.length > MAX_STRING_LENGTH) {
			errors.push(`${where}：文字超過 ${MAX_STRING_LENGTH} 字`);
		}
		if (LINK_KEYS.has(key) && !LINK_PATTERN.test(value)) {
			errors.push(`${where}：連結必須是站內路徑（/xxx）或 https 網址，收到 "${value}"`);
		}
		if (IMAGE_KEYS.has(key) && !IMAGE_PATTERN.test(value)) {
			errors.push(`${where}：圖片必須位於 /images/uploads/，收到 "${value}"`);
		}
		return;
	}
	if (Array.isArray(value)) {
		value.forEach((item, i) => check(item, key, file, `${path}[${i}]`));
		return;
	}
	if (value && typeof value === 'object') {
		for (const [k, v] of Object.entries(value)) {
			check(v, k, file, `${path}.${k}`);
		}
	}
}

for (const file of listYamlFiles(CONTENT_DIR)) {
	const rel = relative(ROOT, file);
	const size = statSync(file).size;
	if (size > MAX_FILE_BYTES) {
		errors.push(`${rel}：檔案超過 ${MAX_FILE_BYTES / 1024} KB`);
		continue;
	}
	let data;
	try {
		data = yaml.load(readFileSync(file, 'utf8'));
	} catch (err) {
		errors.push(`${rel}：YAML 格式錯誤 — ${err.message}`);
		continue;
	}
	check(data, '', file, '');
}

if (errors.length > 0) {
	console.error(`內容驗證失敗，共 ${errors.length} 個問題：`);
	for (const e of errors) console.error(`  - ${e}`);
	process.exit(1);
}
console.log('內容驗證通過');
