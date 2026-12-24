import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const MAGIC = Buffer.from('RSE1', 'ascii');
const ITERATIONS = 210000;
const KEY_LEN = 32;

const rootDir = process.cwd();
const srcDir = path.join(rootDir, 'vault-source');
const srcJsonPath = path.join(srcDir, 'mock-exams.json');
const srcExcerptsDir = path.join(srcDir, 'excerpts');

const outRoot = path.join(rootDir, 'public', 'docs-enc');
const outExcerptsDir = path.join(outRoot, 'excerpts');
const vaultMetaPath = path.join(outRoot, 'vault.json');

const password = (process.env.SAT_FTC_STUDY_PASS || process.env.RESEARCH_STUDIO_PASS || '').trim();
if (!password) {
  console.error('Missing SAT_FTC_STUDY_PASS environment variable.');
  process.exit(1);
}

if (!fs.existsSync(srcJsonPath) || !fs.existsSync(srcExcerptsDir)) {
  console.error('Missing vault-source/mock-exams.json or vault-source/excerpts/.');
  process.exit(1);
}

fs.mkdirSync(outExcerptsDir, { recursive: true });

let salt;
if (fs.existsSync(vaultMetaPath)) {
  const existing = JSON.parse(fs.readFileSync(vaultMetaPath, 'utf8'));
  if (typeof existing.saltHex === 'string' && existing.saltHex.length === 32) {
    salt = Buffer.from(existing.saltHex, 'hex');
  }
}
if (!salt) {
  salt = crypto.randomBytes(16);
}

const key = crypto.pbkdf2Sync(password, salt, ITERATIONS, KEY_LEN, 'sha256');

function encryptBuffer(plainBuf) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const enc = Buffer.concat([cipher.update(plainBuf), cipher.final()]);
  const tag = cipher.getAuthTag();
  const iterBuf = Buffer.alloc(4);
  iterBuf.writeUInt32BE(ITERATIONS, 0);
  // Web Crypto AES-GCM expects ciphertext || 16-byte authTag
  return Buffer.concat([MAGIC, iterBuf, salt, iv, enc, tag]);
}

// 1. Auth sentinel
const sentinelPlain = Buffer.from(
  JSON.stringify({ ok: true, app: 'sat-ftc-study-studio', version: 1 }),
  'utf8',
);
fs.writeFileSync(path.join(outRoot, 'auth-check.enc'), encryptBuffer(sentinelPlain));

// 2. Encrypt all excerpt WebP images
const webpFiles = fs
  .readdirSync(srcExcerptsDir)
  .filter((f) => f.endsWith('.webp'))
  .sort();

let totalPlainBytes = 0;
let totalEncBytes = 0;
for (const fname of webpFiles) {
  const plain = fs.readFileSync(path.join(srcExcerptsDir, fname));
  const enc = encryptBuffer(plain);
  totalPlainBytes += plain.length;
  totalEncBytes += enc.length;
  fs.writeFileSync(path.join(outExcerptsDir, `${fname}.enc`), enc);
}

// 3. Rewrite imageUrl in dataset (evidence + questionFigure) to encrypted paths and encrypt mock-exams.json
const dataset = JSON.parse(fs.readFileSync(srcJsonPath, 'utf8'));
for (const q of dataset.questions || []) {
  if (
    q.questionFigure &&
    typeof q.questionFigure.imageUrl === 'string' &&
    q.questionFigure.imageUrl.startsWith('./excerpts/')
  ) {
    const base = q.questionFigure.imageUrl.slice('./excerpts/'.length);
    q.questionFigure.imageUrl = `./docs-enc/excerpts/${base}.enc`;
  }
  for (const ev of q.evidence || []) {
    if (typeof ev.imageUrl === 'string' && ev.imageUrl.startsWith('./excerpts/')) {
      const base = ev.imageUrl.slice('./excerpts/'.length);
      ev.imageUrl = `./docs-enc/excerpts/${base}.enc`;
    }
  }
}
const jsonPlain = Buffer.from(JSON.stringify(dataset), 'utf8');
const jsonEnc = encryptBuffer(jsonPlain);
fs.writeFileSync(path.join(outRoot, 'mock-exams.json.enc'), jsonEnc);
totalPlainBytes += jsonPlain.length;
totalEncBytes += jsonEnc.length;

// 4. Write vault metadata
const meta = {
  version: 1,
  cipher: 'AES-256-GCM',
  kdf: 'PBKDF2-SHA256',
  iterations: ITERATIONS,
  saltHex: salt.toString('hex'),
  encryptedExcerpts: webpFiles.length,
  encryptedDataset: 'mock-exams.json.enc',
};
fs.writeFileSync(vaultMetaPath, `${JSON.stringify(meta, null, 2)}\n`, 'utf8');

console.log(
  `Encrypted ${webpFiles.length} WebP excerpts + mock-exams.json + auth-check.enc (${(totalEncBytes / (1024 * 1024)).toFixed(2)} MB total, salt=${meta.saltHex}).`,
);
