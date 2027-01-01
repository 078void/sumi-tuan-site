import { getCollection } from 'astro:content';

type NavItem = { label: string; link: string };

// 後台新增的自訂頁面（show_in_nav 為 true 的），依 order 排序
export async function extraPageNavItems(flag: 'show_in_nav' | 'show_in_footer' = 'show_in_nav'): Promise<NavItem[]> {
	const pages = await getCollection('extra');
	return pages
		.filter((p) => p.data[flag] !== false)
		.sort((a, b) => (a.data.order ?? 100) - (b.data.order ?? 100))
		.map((p) => ({ label: p.data.nav_label || p.data.title, link: `/${p.id}.html` }));
}

// 頁首導覽：設定檔的項目 + 自訂頁面，「後台」連結永遠放在最後
export async function navWithExtraPages(siteNav: NavItem[]): Promise<NavItem[]> {
	const extras = await extraPageNavItems('show_in_nav');
	const isAdmin = (item: NavItem) => item.link.startsWith('/admin');
	return [...siteNav.filter((i) => !isAdmin(i)), ...extras, ...siteNav.filter(isAdmin)];
}
