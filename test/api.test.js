const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');

let server;
let baseUrl;

test.before(async () => {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'crm-test-'));
  process.env.CRM_DB_DIR = tmpDir;
  const { createServer } = require('../server');
  server = createServer();
  await new Promise((resolve) => server.listen(0, resolve));
  const { port } = server.address();
  baseUrl = `http://127.0.0.1:${port}`;
});

test.after(async () => {
  await new Promise((resolve) => server.close(resolve));
});

test('CRUD and import/export', async () => {
  const createRes = await fetch(`${baseUrl}/api/customers`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ firstName: 'Jana', lastName: 'Novakova', email: 'jana@example.com', status: 'Lead' })
  });
  assert.equal(createRes.status, 201);
  const created = await createRes.json();
  assert.equal(created.id, 1);

  const listRes = await fetch(`${baseUrl}/api/customers`);
  const list = await listRes.json();
  assert.equal(list.length, 1);

  const updateRes = await fetch(`${baseUrl}/api/customers/1`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ firstName: 'Jana', lastName: 'Kovacova', status: 'Aktívny' })
  });
  const updated = await updateRes.json();
  assert.equal(updated.lastName, 'Kovacova');

  const exportRes = await fetch(`${baseUrl}/api/customers/export.csv`);
  const csv = await exportRes.text();
  assert.match(csv, /firstName,lastName,email/);

  const importRes = await fetch(`${baseUrl}/api/customers/import`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ csvText: 'firstName,lastName,email\nPeter,Malik,peter@example.com' })
  });
  assert.equal(importRes.status, 201);

  const deleteRes = await fetch(`${baseUrl}/api/customers/1`, { method: 'DELETE' });
  assert.equal(deleteRes.status, 204);
});
