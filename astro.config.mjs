// @ts-check
import { defineConfig } from 'astro/config';

// https://astro.build/config
export default defineConfig({
	site: 'https://sumi-tuan-site.pages.dev',
	build: {
		// 輸出成 itinerary.html 這種檔名，網址與原網站相同
		format: 'file',
	},
});
