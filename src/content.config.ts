import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';

// 網站設定（頁首、頁尾、分享資訊）
const site = defineCollection({
	loader: glob({ pattern: 'settings.yml', base: './src/content/site' }),
});

// 各頁面內容，每個 .yml 對應一個固定頁面
const pages = defineCollection({
	loader: glob({ pattern: '*.yml', base: './src/content/pages' }),
});

// 後台新增的自訂頁面，每個 .md 對應一頁（網址 /檔名.html）
const extra = defineCollection({
	loader: glob({ pattern: '*.md', base: './src/content/extra' }),
});

export const collections = { site, pages, extra };
