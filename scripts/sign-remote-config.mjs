#!/usr/bin/env node
/**
 * Signs the remote configuration payload with Ed25519 (F3).
 *
 * Usage:
 *   REMOTE_CONFIG_SIGNING_KEY_HEX=<64 hex chars> \
 *     node scripts/sign-remote-config.mjs [config.json] [config.json.sig]
 *
 * The private key must come from an environment/secret store only — never
 * commit it. The script prints the matching public key (hex) to embed as
 * REMOTE_CONFIG_PUBLIC_KEY_HEX in src/core/remoteGate.ts.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { ed25519 } from '@noble/curves/ed25519.js';

const configPath = process.argv[2] ?? 'site/config.json';
const signaturePath = process.argv[3] ?? `${configPath}.sig`;
const secretHex = (process.env.REMOTE_CONFIG_SIGNING_KEY_HEX ?? '').trim().toLowerCase();

if (!/^[0-9a-f]{64}$/.test(secretHex)) {
  console.error('REMOTE_CONFIG_SIGNING_KEY_HEX must be exactly 64 hex characters (32 bytes).');
  process.exit(1);
}

const secretKey = new Uint8Array(Buffer.from(secretHex, 'hex'));
const payload = readFileSync(configPath);
const signature = ed25519.sign(payload, secretKey);
writeFileSync(signaturePath, `${Buffer.from(signature).toString('hex')}\n`);
const publicKey = ed25519.getPublicKey(secretKey);
console.log(`Signed ${configPath} -> ${signaturePath}`);
console.log(`Public key (embed in remoteGate.ts): ${Buffer.from(publicKey).toString('hex')}`);
