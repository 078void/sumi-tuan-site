// 驗證 src/content 下的內容（YAML 與 Markdown 頁面），避免 CMS 投稿帶入不安全的連結、圖片或 HTML。
// 用法：node scripts/validate-content.mjs
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { basename, join, relative } from 'node:path';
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

// 自訂頁面（Markdown）的網址代號：小寫英數與連字號，且不能與既有頁面重複
const PAGE_SLUG_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const RESERVED_SLUGS = new Set(['index', 'itinerary', 'composition', 'members', 'notes', 'admin']);

const errors = [];

function listContentFiles(dir) {
	return readdirSync(dir).flatMap((name) => {
		const full = join(dir, name);
		if (statSync(full).isDirectory()) return listContentFiles(full);
		return /\.(ya?ml|md)$/.test(name) ? [full] : [];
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

// Markdown 頁面：檢查檔名、frontmatter、內文是否含 HTML 標籤與不安全的連結
function checkMarkdown(file, rel, text) {
	const name = basename(file, '.md');
	if (!PAGE_SLUG_PATTERN.test(name)) {
		errors.push(`${rel}：檔名只能用小寫英文、數字與連字號`);
	}
	if (RESERVED_SLUGS.has(name)) {
		errors.push(`${rel}：「${name}」是保留的網址，請換一個`);
	}

	const match = text.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
	if (!match) {
		errors.push(`${rel}：缺少 frontmatter（檔案開頭的 --- 區塊）`);
		return;
	}
	let front;
	try {
		front = yaml.load(match[1]) || {};
	} catch (err) {
		errors.push(`${rel}：frontmatter YAML 格式錯誤 — ${err.message}`);
		return;
	}
	check(front, '', file, 'frontmatter');

	const body = match[2];
	// 內文不允許原始 HTML（避免 <script> 等），只允許 Markdown 語法
	if (/<\/?[a-zA-Z][^>]*>/.test(body)) {
		errors.push(`${rel}：內文不可包含 HTML 標籤，請只使用 Markdown 語法`);
	}
	// 內文的連結與圖片也必須通過同樣的連結規則
	for (const m of body.matchAll(/\]\(([^)\s]+)/g)) {
		if (!LINK_PATTERN.test(m[1]) && !IMAGE_PATTERN.test(m[1])) {
			errors.push(`${rel}：內文連結不安全 "${m[1]}"`);
		}
	}
}

for (const file of listContentFiles(CONTENT_DIR)) {
	const rel = relative(ROOT, file);
	const size = statSync(file).size;
	if (size > MAX_FILE_BYTES) {
		errors.push(`${rel}：檔案超過 ${MAX_FILE_BYTES / 1024} KB`);
		continue;
	}
	const text = readFileSync(file, 'utf8');
	if (file.endsWith('.md')) {
		checkMarkdown(file, rel, text);
		continue;
	}
	let data;
	try {
		data = yaml.load(text);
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
