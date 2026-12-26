#!/usr/bin/env node
// 本地数据自检：node tools/validate-data.mjs
// 不联网、不写入文件，只用 Node 内置模块。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const readJson = (rel) => JSON.parse(fs.readFileSync(path.join(root, rel), 'utf8'));
const errors = [];
const fail = (message) => errors.push(message);

const tags = readJson('data/tags.json');
const data = readJson('data/questions.json');
const knowledgeIds = new Set(tags.knowledge_groups.flatMap(g => g.items.map(i => i.id)));
const methodIds = new Set(tags.method_groups.flatMap(g => g.items.map(i => i.id)));
const questions = data.questions || [];
const ids = new Set();
const orders = new Set();
const required = ['question_id', 'display_no', 'paper_order', 'source_page', 'knowledge_tag_ids',
  'method_tag_ids', 'answer', 'process', 'question_images', 'figure_images', 'ocr_text'];

for (const group of tags.knowledge_groups) {
  for (const item of group.items) {
    if (!String(item.definition || '').trim()) fail(`${item.id}: 知识点缺少 definition`);
    if ((String(item.definition || '').match(/\*\*/g) || []).length % 2) fail(`${item.id}: definition 的 ** 强调未配对`);
    if (!String(item.plain_definition || '').trim()) fail(`${item.id}: 知识点缺少 plain_definition（人话版）`);
    if ((String(item.plain_definition || '').match(/\*\*/g) || []).length % 2) fail(`${item.id}: plain_definition 的 ** 强调未配对`);
  }
}

for (const q of questions) {
  const id = q.question_id || '(missing id)';
  for (const key of required) if (!(key in q)) fail(`${id}: 缺少字段 ${key}`);
  if (!/^q\d{3,}$/.test(q.question_id || '')) fail(`${id}: question_id 格式应为 q001 起`);
  if (ids.has(q.question_id)) fail(`${id}: question_id 重复`);
  ids.add(q.question_id);
  if (orders.has(q.paper_order)) fail(`${id}: paper_order 重复`);
  orders.add(q.paper_order);
  if (!Array.isArray(q.knowledge_tag_ids) || !q.knowledge_tag_ids.length) fail(`${id}: 知识点为空`);
  if (!Array.isArray(q.method_tag_ids) || !q.method_tag_ids.length) fail(`${id}: 题型为空`);
  for (const k of q.knowledge_tag_ids || []) if (!knowledgeIds.has(k)) fail(`${id}: 未受控知识点 ${k}`);
  for (const m of q.method_tag_ids || []) if (!methodIds.has(m)) fail(`${id}: 未受控题型 ${m}`);
  if (!Array.isArray(q.process) || !q.process.length) fail(`${id}: 过程为空`);
  const union = new Set();
  for (const p of q.process || []) {
    for (const m of p.method_tag_ids || []) {
      if (!methodIds.has(m)) fail(`${id}: 过程含未受控题型 ${m}`);
      union.add(m);
    }
    if (!String(p.content || '').trim()) fail(`${id}: 过程正文为空`);
    if (p.content && !/\*\*[^*]+\*\*/.test(p.content)) fail(`${id}: 过程正文缺少分步小标题（**小标题**）`);
  }
  if (union.size !== new Set(q.method_tag_ids || []).size || [...union].some(m => !q.method_tag_ids.includes(m))) {
    fail(`${id}: 顶层题型必须等于各解法题型之并集`);
  }
  if (!Array.isArray(q.question_images) || !q.question_images.length) fail(`${id}: 没有题目图片`);
  for (const rel of [...(q.question_images || []), ...(q.figure_images || [])]) {
    if (!fs.existsSync(path.join(root, rel))) fail(`${id}: 图片不存在 ${rel}`);
  }
  for (const [key, value] of Object.entries(q)) {
    if (/status|audit|review/i.test(key)) fail(`${id}: 不应有审核状态字段 ${key}`);
  }
  if (!Number.isInteger(q.source_page) || q.source_page < 1) fail(`${id}: source_page 应为正整数`);
  if (String(q.answer || '').trim() === '') fail(`${id}: 答案为空`);
}

if (errors.length) {
  console.error(`校验失败（${errors.length} 项）：`);
  for (const e of errors) console.error(' - ' + e);
  process.exit(1);
}
console.log(`校验通过：${questions.length} 道题（均为分步讲解），${knowledgeIds.size} 个带严谨定义＋人话版的知识点，${methodIds.size} 个解题方法标签。`);
console.log(`图片：${questions.reduce((n, q) => n + q.question_images.length + q.figure_images.length, 0)} 个文件引用均存在。`);
