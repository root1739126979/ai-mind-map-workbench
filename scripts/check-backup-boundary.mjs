import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const schemaPath = resolve('apps/api/prisma/schema.prisma');
const schema = readFileSync(schemaPath, 'utf8');
const requiredModels = ['Snapshot', 'Document', 'DocumentChunk', 'SourceRef', 'ExportRecord', 'ShareLink', 'VectorIndexEntry'];
const missingModels = requiredModels.filter((modelName) => !new RegExp(`model\\s+${modelName}\\s+\\{`).test(schema));

if (missingModels.length > 0) {
  console.error(`Backup boundary check failed. Missing Prisma models: ${missingModels.join(', ')}`);
  process.exit(1);
}

console.log(`Backup boundary check passed for ${requiredModels.length} durable/rebuildable boundary models.`);
