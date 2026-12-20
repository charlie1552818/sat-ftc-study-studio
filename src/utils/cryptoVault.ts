const MAGIC = [0x52, 0x53, 0x45, 0x31]; // "RSE1"
const HEADER_LEN = 36;
const AUTH_CHECK_URL = './docs-enc/auth-check.enc';
const ENC_CACHE_NAME = 'sat-ftc-study-enc-v1';
const SESSION_KEY_STORAGE = 'sat-ftc-study-vault-session-v1';
const LOCAL_KEY_STORAGE = 'sat-ftc-study-vault-local-v1';
const STALL_TIMEOUT_MS = 25000;

const keyCache = new Map<string, CryptoKey>();
const activeBlobUrls = new Set<string>();
const imagePromiseCache = new Map<string, Promise<string>>();
const lockListeners = new Set<() => void>();
let vaultEpoch = 0;

export function onVaultLock(listener: () => void): () => void {
  lockListeners.add(listener);
  return () => lockListeners.delete(listener);
}

function bytesToHex(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i++) {
    out += bytes[i].toString(16).padStart(2, '0');
  }
  return out;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array<ArrayBuffer> {
  const binary = atob(b64);
  const out = new Uint8Array(new ArrayBuffer(binary.length));
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

function toArrayBufferSlice(view: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(new ArrayBuffer(view.byteLength));
  copy.set(view);
  return copy.buffer;
}

interface ParsedEnvelope {
  iterations: number;
  salt: Uint8Array;
  saltHex: string;
  iv: Uint8Array;
  ciphertext: Uint8Array;
}

function parseEnvelope(bytes: Uint8Array): ParsedEnvelope {
  if (bytes.byteLength < HEADER_LEN + 16) {
    throw new Error('加密数据格式不完整');
  }
  for (let i = 0; i < 4; i++) {
    if (bytes[i] !== MAGIC[i]) {
      throw new Error('不支持的加密文件头部');
    }
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const iterations = view.getUint32(4, false);
  const salt = bytes.subarray(8, 24);
  const iv = bytes.subarray(24, 36);
  const ciphertext = bytes.subarray(36);
  return {
    iterations,
    salt,
    saltHex: bytesToHex(salt),
    iv,
    ciphertext,
  };
}

function ensureWebCrypto(): SubtleCrypto {
  if (typeof window === 'undefined' || !window.crypto || !window.crypto.subtle) {
    throw new Error('当前浏览器环境不支持 Web Crypto API，请通过 HTTPS 或 localhost 访问');
  }
  return window.crypto.subtle;
}

async function deriveAesKey(
  password: string,
  salt: Uint8Array,
  iterations: number,
): Promise<CryptoKey> {
  const subtle = ensureWebCrypto();
  const encoder = new TextEncoder();
  const baseKey = await subtle.importKey(
    'raw',
    encoder.encode(password),
    'PBKDF2',
    false,
    ['deriveKey'],
  );
  return await subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: toArrayBufferSlice(salt),
      iterations,
      hash: 'SHA-256',
    },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    true,
    ['decrypt'],
  );
}

async function decryptWithKey(env: ParsedEnvelope, key: CryptoKey): Promise<Uint8Array<ArrayBuffer>> {
  const subtle = ensureWebCrypto();
  const plainBuf = await subtle.decrypt(
    { name: 'AES-GCM', iv: toArrayBufferSlice(env.iv) },
    key,
    toArrayBufferSlice(env.ciphertext),
  );
  return new Uint8Array(plainBuf);
}

async function fetchAuthSentinel(): Promise<Uint8Array> {
  const res = await fetch(AUTH_CHECK_URL, { credentials: 'same-origin', cache: 'no-store' });
  if (!res.ok) {
    throw new Error(`无法读取校验密文，状态码 ${res.status}`);
  }
  return new Uint8Array(await res.arrayBuffer());
}

function clearStoredKeys() {
  try {
    window.sessionStorage.removeItem(SESSION_KEY_STORAGE);
    window.localStorage.removeItem(LOCAL_KEY_STORAGE);
  } catch {
    // ignore storage errors
  }
}

export async function unlockVault(
  password: string,
  rememberOnDevice: boolean,
): Promise<{ ok: boolean; error?: string }> {
  try {
    const sentinelBytes = await fetchAuthSentinel();
    const env = parseEnvelope(sentinelBytes);
    const key = await deriveAesKey(password, env.salt, env.iterations);
    const plain = await decryptWithKey(env, key);
    const parsed = JSON.parse(new TextDecoder().decode(plain)) as { ok?: boolean };
    if (!parsed.ok) {
      return { ok: false, error: '访问密码校验未通过，请重试。' };
    }
    keyCache.set(env.saltHex, key);
    const subtle = ensureWebCrypto();
    const raw = new Uint8Array(await subtle.exportKey('raw', key));
    const sessionRecord = JSON.stringify({
      saltHex: env.saltHex,
      rawKeyB64: bytesToBase64(raw),
    });
    try {
      window.sessionStorage.setItem(SESSION_KEY_STORAGE, sessionRecord);
      if (rememberOnDevice) {
        window.localStorage.setItem(LOCAL_KEY_STORAGE, sessionRecord);
      } else {
        window.localStorage.removeItem(LOCAL_KEY_STORAGE);
      }
    } catch {
      // ignore storage quota errors
    }
    return { ok: true };
  } catch (err) {
    const msg = err instanceof Error ? err.message : '';
    if (msg.includes('Web Crypto') || msg.includes('无法读取校验密文')) {
      return { ok: false, error: msg };
    }
    return { ok: false, error: '访问密码不正确，请核对后重试。' };
  }
}

export async function tryRestoreVaultSession(): Promise<boolean> {
  try {
    let rawRecord: string | null = null;
    try {
      rawRecord =
        window.sessionStorage.getItem(SESSION_KEY_STORAGE) ||
        window.localStorage.getItem(LOCAL_KEY_STORAGE);
    } catch {
      return false;
    }
    if (!rawRecord) return false;
    const saved = JSON.parse(rawRecord) as { saltHex?: string; rawKeyB64?: string };
    if (!saved.saltHex || !saved.rawKeyB64) return false;

    const subtle = ensureWebCrypto();
    const key = await subtle.importKey(
      'raw',
      base64ToBytes(saved.rawKeyB64),
      { name: 'AES-GCM' },
      false,
      ['decrypt'],
    );
    const sentinelBytes = await fetchAuthSentinel();
    const env = parseEnvelope(sentinelBytes);
    if (env.saltHex !== saved.saltHex) {
      clearStoredKeys();
      return false;
    }
    const plain = await decryptWithKey(env, key);
    const parsed = JSON.parse(new TextDecoder().decode(plain)) as { ok?: boolean };
    if (!parsed.ok) {
      clearStoredKeys();
      return false;
    }
    keyCache.set(env.saltHex, key);
    return true;
  } catch {
    clearStoredKeys();
    return false;
  }
}

export function lockVault(): void {
  vaultEpoch += 1;
  keyCache.clear();
  imagePromiseCache.clear();
  clearStoredKeys();
  activeBlobUrls.forEach((u) => {
    try {
      URL.revokeObjectURL(u);
    } catch {
      // ignore revoke errors
    }
  });
  activeBlobUrls.clear();
  lockListeners.forEach((fn) => fn());
}

export async function decryptVaultBytes(encBytes: Uint8Array): Promise<Uint8Array<ArrayBuffer>> {
  const env = parseEnvelope(encBytes);
  const key = keyCache.get(env.saltHex);
  if (!key) {
    throw new Error('工作台尚未解锁或密钥已过期，请重新输入访问密码');
  }
  return await decryptWithKey(env, key);
}

async function fetchEncryptedBytes(url: string, useCache: boolean): Promise<Uint8Array> {
  if (useCache && typeof caches !== 'undefined') {
    try {
      const cache = await caches.open(ENC_CACHE_NAME);
      const hit = await cache.match(url);
      if (hit && hit.ok) {
        const buf = await hit.arrayBuffer();
        if (buf.byteLength > HEADER_LEN + 16) {
          return new Uint8Array(buf);
        }
      }
    } catch {
      // ignore cache errors
    }
  }

  const controller = new AbortController();
  let timedOut = false;
  const timer = window.setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, STALL_TIMEOUT_MS);

  try {
    const res = await fetch(url, {
      credentials: 'same-origin',
      cache: useCache ? 'default' : 'no-cache',
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const bytes = new Uint8Array(await res.arrayBuffer());
    if (bytes.byteLength < HEADER_LEN + 16) {
      throw new Error('密文数据不完整，请重试');
    }

    if (useCache && typeof caches !== 'undefined') {
      try {
        const cache = await caches.open(ENC_CACHE_NAME);
        await cache.put(
          url,
          new Response(toArrayBufferSlice(bytes), {
            status: 200,
            headers: {
              'Content-Type': 'application/octet-stream',
              'Content-Length': String(bytes.byteLength),
            },
          }),
        );
      } catch {
        // ignore cache write failure
      }
    }
    return bytes;
  } catch (err) {
    if (timedOut) throw new Error('加密资源下载超时，请重试');
    throw err;
  } finally {
    window.clearTimeout(timer);
  }
}

export async function fetchAndDecryptJson<T>(encUrl: string): Promise<T> {
  const encBytes = await fetchEncryptedBytes(encUrl, false);
  const plainBytes = await decryptVaultBytes(encBytes);
  const text = new TextDecoder().decode(plainBytes);
  return JSON.parse(text) as T;
}

export function fetchAndDecryptImageUrl(encUrl: string): Promise<string> {
  if (!encUrl.endsWith('.enc')) {
    return Promise.resolve(encUrl);
  }
  const cached = imagePromiseCache.get(encUrl);
  if (cached) return cached;

  const epoch = vaultEpoch;
  const task = (async () => {
    const encBytes = await fetchEncryptedBytes(encUrl, true);
    const plainBytes = await decryptVaultBytes(encBytes);
    const blob = new Blob([plainBytes], { type: 'image/webp' });
    const blobUrl = URL.createObjectURL(blob);
    if (epoch !== vaultEpoch) {
      URL.revokeObjectURL(blobUrl);
      throw new Error('工作台已锁定');
    }
    activeBlobUrls.add(blobUrl);
    return blobUrl;
  })();

  imagePromiseCache.set(encUrl, task);
  task.catch(() => {
    if (imagePromiseCache.get(encUrl) === task) {
      imagePromiseCache.delete(encUrl);
    }
  });
  return task;
}
