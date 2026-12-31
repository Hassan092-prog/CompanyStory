// Copies Claude Code chats for this project into ai-chats/ as Markdown.
// It is a straight copy of the log: no message from the user or from Claude is rewritten or shortened.
// Left out: Claude's internal reasoning, images, and the app's own background notes.
// Tool output (files, screenshots, search results) is cut at LIMIT characters, and says so where it happens.
// Usage: node scripts/export-chat.mjs <folder with the .jsonl logs>
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const LIMIT = 3000;
const source = process.argv[2];
if (!source) { console.error('Give the folder that holds the .jsonl chat logs.'); process.exit(1); }
const out = resolve(import.meta.dirname, '..', 'ai-chats');
mkdirSync(out, { recursive: true });

const fence = (text, lang = '') => {
  const ticks = '`'.repeat(Math.max(3, ...[...text.matchAll(/`+/g)].map((m) => m[0].length + 1)));
  return `${ticks}${lang}\n${text}\n${ticks}`;
};
const cut = (text) => (text.length > LIMIT ? `${text.slice(0, LIMIT)}\n[… ${text.length - LIMIT} more characters of tool output not copied]` : text);
const plain = (content) => (typeof content === 'string' ? content : (content ?? []).map((c) => (c.type === 'text' ? c.text : `[${c.type}]`)).join('\n'));

for (const file of readdirSync(source).filter((f) => f.endsWith('.jsonl'))) {
  const parts = [];
  let started = '';
  for (const line of readFileSync(join(source, file), 'utf8').split('\n')) {
    if (!line.trim()) continue;
    const entry = JSON.parse(line);
    if (!['user', 'assistant'].includes(entry.type) || entry.isMeta || !entry.message) continue;
    started ||= entry.timestamp ?? '';
    const blocks = typeof entry.message.content === 'string' ? [{ type: 'text', text: entry.message.content }] : entry.message.content;
    for (const b of blocks) {
      if (b.type === 'text') parts.push(`## ${entry.type === 'user' ? 'User' : 'Claude'}\n\n${b.text}`);
      if (b.type === 'tool_use') parts.push(`### Claude used a tool: ${b.name}\n\n${fence(JSON.stringify(b.input, null, 2).replaceAll('\\n', '\n'), 'text')}`);
      if (b.type === 'tool_result') parts.push(`### Tool output\n\n${fence(cut(plain(b.content)), 'text')}`);
    }
  }
  if (!parts.length) continue;
  const name = `${(started || 'chat').slice(0, 10)}-claude-code-${file.slice(0, 8)}.md`;
  writeFileSync(join(out, name), `# Claude Code chat, ${started.slice(0, 10)}\n\nCopied from the Claude Code log by scripts/export-chat.mjs. Every message is complete and unedited. Long tool output is cut, and marked where it is. Claude's internal reasoning, images and the app's background notes are not included.\n\n${parts.join('\n\n')}\n`);
  console.log(`${name}: ${parts.length} parts`);
}
