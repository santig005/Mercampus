import { expect } from '@playwright/test';

export const menuButton = page => page.getByRole('button', { name: /^(Menú|Menu)$/ });

// Pressed until it answers: right after a load the page may not be hydrated yet.
export async function openMenu(page) {
  const button = menuButton(page);
  await expect(async () => {
    if ((await button.getAttribute('aria-expanded')) !== 'true') await button.click();
    await expect(button).toHaveAttribute('aria-expanded', 'true', { timeout: 1000 });
  }).toPass({ timeout: 15_000 });
}
