// Explicit local review mode only. No mailbox endpoint is accessible to the page.
// Enter in the terminal opens the latest captured proof in this isolated browser.
import { createInterface } from 'node:readline/promises';
import { stdin, stdout } from 'node:process';
import { lab } from './identity-lab.mjs';
import { chrome } from './identity-chrome.mjs';

const { dir, worker, control } = await lab();
let browser;
const terminal = createInterface({input:stdin, output:stdout});
try {
  browser = await chrome(dir, true);
  const page = await browser.page();
  await page.go('/auth');
  console.log('Synthetic accounts only. Use a fresh @example.invalid address.');
  for (;;) {
    const command = await terminal.question('Enter opens the newest captured link. Type exit to stop. ');
    if (command.trim() === 'exit') break;
    const messages = await control('mail');
    const mail = Array.isArray(messages) && messages.reverse().find(m => m.link);
    if (mail) await page.go(mail.link);
    else console.log('No new link.');
  }
} finally {
  terminal.close();
  browser?.close();
  await worker.dispose();
}
