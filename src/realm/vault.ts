export type Sealed = {
  mode: 'LIMITBREAK-AES-GCM-1'
  salt: string
  iv: string
  data: string
  id: string
}
export type Secret = { key: CryptoKey; salt: string }
export function encode(bytes: Uint8Array) {
  let result = ''
  for (let i = 0; i < bytes.length; i += 12000)
    result += String.fromCharCode(...bytes.subarray(i, i + 12000))
  return btoa(result)
}
export function decode(text: string) {
  const raw = atob(text),
    bytes = new Uint8Array(raw.length)
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i)
  return bytes
}
export async function derive(
  pass: string,
  salt = encode(crypto.getRandomValues(new Uint8Array(16))),
): Promise<Secret> {
  if (!pass || salt.length !== 24) throw Error('Enter the save passphrase.')
  const material = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(pass),
    'PBKDF2',
    false,
    ['deriveKey'],
  )
  const key = await crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt: decode(salt), hash: 'SHA-256', iterations: 600000 },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  )
  return { key, salt }
}
export async function seal(data: string, secret: Secret): Promise<Sealed> {
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const bytes = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    secret.key,
    new TextEncoder().encode(data),
  )
  return {
    mode: 'LIMITBREAK-AES-GCM-1',
    iv: encode(iv),
    id: crypto.randomUUID(),
    salt: secret.salt,
    data: encode(new Uint8Array(bytes)),
  }
}
export async function unseal(box: Sealed, secret: Secret) {
  if (box.mode !== 'LIMITBREAK-AES-GCM-1' || box.salt !== secret.salt || box.iv.length !== 16)
    throw Error('Invalid locked save.')
  const bytes = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: decode(box.iv) },
    secret.key,
    decode(box.data),
  )
  return new TextDecoder().decode(bytes)
}
