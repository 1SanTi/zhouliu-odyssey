// Use glTF Transform to share identical accessors and remove unused data.
import { NodeIO } from '@gltf-transform/core';
import { dedup, prune, weld } from '@gltf-transform/functions';
import validator from 'gltf-validator';
import { fileURLToPath } from 'node:url';

const path = fileURLToPath(new URL('../assets/winter.glb', import.meta.url));
const io = new NodeIO();
const doc = await io.read(path);
await doc.transform(weld(), dedup(), prune({ keepLeaves: true }));
const bytes = await io.writeBinary(doc);
const { issues } = await validator.validateBytes(bytes);
console.log(bytes.byteLength, issues);
if (issues.numErrors || issues.numWarnings) throw new Error('Check glTF validation');
await io.write(path, doc);
