import type { Page } from '@playwright/test';

export type GroupName = 'Pages' | 'Shots' | 'Look' | 'Export';

/** A group's header. Found by its title, as "Export" also starts the name of a button. */
export const groupHeader = (page: Page, name: GroupName) =>
  page.locator('.group-header', { has: page.getByText(name, { exact: true }) });

/** Opens a group of the side panel, as its controls are out of reach while it is closed. */
export async function openGroup(page: Page, name: GroupName) {
  const header = groupHeader(page, name);
  if ((await header.getAttribute('aria-expanded')) !== 'true') await header.click();
}
