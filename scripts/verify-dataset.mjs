import fs from 'node:fs';
import path from 'node:path';
import katex from 'katex';

const root = process.cwd();
const dataPath = path.join(root, 'vault-source', 'mock-exams.json');
if (!fs.existsSync(dataPath)) {
  console.error('Missing vault-source/mock-exams.json');
  process.exit(1);
}
const dataset = JSON.parse(fs.readFileSync(dataPath, 'utf8'));

let formulas = 0;
let katexErrors = 0;
let missingEncrypted = 0;
let missingEvidence = 0;
let missingQuotes = 0;

for (const reqFile of ['auth-check.enc', 'mock-exams.json.enc', 'vault.json']) {
  const full = path.join(root, 'public', 'docs-enc', reqFile);
  if (!fs.existsSync(full) || fs.statSync(full).size < 20) {
    console.error('MISSING ENCRYPTED VAULT FILE:', full);
    missingEncrypted++;
  }
}

for (const q of dataset.questions) {
  const texts = [
    q.title || '',
    q.stemMarkdown || '',
    q.answerMarkdown || '',
    q.questionFigure?.caption || '',
    ...(q.options || []).map((o) => o.text || ''),
    ...(q.blanks || []).map((b) => `${b.label || ''} ${b.hint || ''}`),
    ...(q.evidence || []).map((e) => e.whyRelevant || ''),
  ];
  if (q.questionFigure && q.questionFigure.imageUrl) {
    const fBase = path.basename(q.questionFigure.imageUrl);
    const fEnc = path.join(root, 'public', 'docs-enc', 'excerpts', `${fBase}.enc`);
    if (!fs.existsSync(fEnc) || fs.statSync(fEnc).size < 1000) {
      missingEncrypted++;
      console.error('MISSING/EMPTY ENCRYPTED QUESTION FIGURE:', q.id, fEnc);
    }
  }
  if (q.type === '代码填空题') {
    if (!q.codeSnippet?.template || !Array.isArray(q.blanks) || q.blanks.length === 0) {
      missingEvidence++;
      console.error('INVALID CODE BLANK QUESTION:', q.id);
    } else {
      for (let bi = 0; bi < q.blanks.length; bi++) {
        if (!q.codeSnippet.template.includes(`___BLANK_${bi + 1}___`)) {
          missingEvidence++;
          console.error('MISSING BLANK PLACEHOLDER:', q.id, `___BLANK_${bi + 1}___`);
        }
      }
    }
  }
  for (const t of texts) {
    const withoutCode = t.replace(/```[\s\S]*?```|`[^`\n]+?`/g, '');
    const re = /\$\$([\s\S]*?)\$\$|\$([^$\n]+?)\$/g;
    let match;
    while ((match = re.exec(withoutCode)) !== null) {
      formulas++;
      const tex = match[1] !== undefined ? match[1] : match[2];
      const disp = match[1] !== undefined;
      try {
        katex.renderToString(tex, { displayMode: disp, throwOnError: true, strict: 'ignore' });
      } catch (err) {
        katexErrors++;
        console.error('KATEX ERR:', q.id, err.message, '| TEX:', tex.slice(0, 120));
      }
    }
  }
  if (!Array.isArray(q.evidence) || q.evidence.length === 0) {
    missingEvidence++;
    console.error('MISSING EVIDENCE:', q.id);
    continue;
  }
  for (const ev of q.evidence) {
    if (!ev.quote || !ev.quote.trim()) {
      missingQuotes++;
      console.error('MISSING QUOTE:', q.id, ev.docCode);
    }
    const base = path.basename(ev.imageUrl || '');
    const encFull = path.join(root, 'public', 'docs-enc', 'excerpts', `${base}.enc`);
    if (!fs.existsSync(encFull) || fs.statSync(encFull).size < 1000) {
      missingEncrypted++;
      console.error('MISSING/EMPTY ENCRYPTED EXCERPT:', q.id, encFull);
    }
  }
}

// Verify zero plaintext webp/pdf/mock-exams.json remain inside public/
const leakedPlaintext = [];
function walkPublic(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walkPublic(full);
    } else if (
      entry.name.endsWith('.webp') ||
      entry.name.endsWith('.pdf') ||
      entry.name === 'mock-exams.json'
    ) {
      leakedPlaintext.push(full);
    }
  }
}
walkPublic(path.join(root, 'public'));

console.log(
  `Verified ${dataset.papers.length} papers, ${dataset.questions.length} questions, ${formulas} KaTeX formulas (${katexErrors} errors), missingEvidence=${missingEvidence}, missingQuotes=${missingQuotes}, missingEncrypted=${missingEncrypted}, leakedPlaintext=${leakedPlaintext.length}.`,
);
if (
  katexErrors > 0 ||
  missingEncrypted > 0 ||
  missingEvidence > 0 ||
  missingQuotes > 0 ||
  leakedPlaintext.length > 0
) {
  if (leakedPlaintext.length > 0) console.error('LEAKED PLAINTEXT:', leakedPlaintext);
  process.exit(1);
}
