import { BlobServiceClient } from '@azure/storage-blob';

function container() {
  const connection = process.env.AzureWebJobsStorage;
  if (!connection) throw new Error('Missing AzureWebJobsStorage.');
  return BlobServiceClient.fromConnectionString(connection).getContainerClient('daytrayd');
}

export async function readJson(path) {
  try {
    const data = await container().getBlockBlobClient(path).downloadToBuffer();
    return JSON.parse(data.toString('utf8'));
  } catch (error) {
    if (error.statusCode === 404) return null;
    throw error;
  }
}

export async function writeJson(path, data, onlyIfAbsent = false) {
  const client = container();
  await client.createIfNotExists();
  try {
    await client.getBlockBlobClient(path).uploadData(Buffer.from(JSON.stringify(data)), {
      blobHTTPHeaders: { blobContentType: 'application/json' },
      ...(onlyIfAbsent ? { conditions: { ifNoneMatch: '*' } } : {})
    });
    return true;
  } catch (error) {
    if (onlyIfAbsent && error.statusCode === 412) return false;
    throw error;
  }
}

export async function listDates(prefix) {
  const dates = [];
  try {
    for await (const blob of container().listBlobsFlat({ prefix: `${prefix}/` })) {
      const match = new RegExp(`^${prefix}/(\\d{4}-\\d{2}-\\d{2})\\.json$`).exec(blob.name);
      if (match) dates.push(match[1]);
    }
  } catch (error) {
    if (error.statusCode === 404) return [];
    throw error;
  }
  return dates.sort().reverse();
}
