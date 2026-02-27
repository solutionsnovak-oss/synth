const http = require('node:http');
const fs = require('node:fs/promises');
const path = require('node:path');
const { URL } = require('node:url');

const PORT = Number(process.env.PORT || 3000);
const DB_DIR = process.env.CRM_DB_DIR || path.join(__dirname, 'data');
const DB_FILE = path.join(DB_DIR, 'customers.json');
const PUBLIC_DIR = path.join(__dirname, 'public');

const emptyDb = { nextId: 1, customers: [] };

async function ensureDb() {
  await fs.mkdir(DB_DIR, { recursive: true });
  try {
    await fs.access(DB_FILE);
  } catch {
    await fs.writeFile(DB_FILE, JSON.stringify(emptyDb, null, 2), 'utf8');
  }
}

async function readDb() {
  await ensureDb();
  return JSON.parse(await fs.readFile(DB_FILE, 'utf8'));
}

async function writeDb(db) {
  await fs.writeFile(DB_FILE, JSON.stringify(db, null, 2), 'utf8');
}

function normalizeCustomer(input) {
  const normalize = (value) => String(value ?? '').trim();
  return {
    firstName: normalize(input.firstName),
    lastName: normalize(input.lastName),
    email: normalize(input.email),
    phone: normalize(input.phone),
    company: normalize(input.company),
    status: normalize(input.status),
    notes: normalize(input.notes),
    updatedAt: new Date().toISOString()
  };
}

function sendJson(res, statusCode, payload) {
  res.writeHead(statusCode, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(payload));
}

function parseCsvLine(line) {
  const out = [];
  let current = '';
  let quoted = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (quoted && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        quoted = !quoted;
      }
    } else if (ch === ',' && !quoted) {
      out.push(current);
      current = '';
    } else {
      current += ch;
    }
  }
  out.push(current);
  return out;
}

function parseCsv(csvText) {
  const lines = csvText.split(/\r?\n/).filter((line) => line.trim().length > 0);
  if (lines.length === 0) return [];
  const headers = parseCsvLine(lines[0]).map((h) => h.trim());
  return lines.slice(1).map((line) => {
    const values = parseCsvLine(line);
    const row = {};
    headers.forEach((header, index) => {
      row[header] = values[index] ?? '';
    });
    return row;
  });
}

function toCsv(customers) {
  const columns = ['id', 'firstName', 'lastName', 'email', 'phone', 'company', 'status', 'notes', 'createdAt', 'updatedAt'];
  const escape = (value) => {
    const text = String(value ?? '');
    if (text.includes(',') || text.includes('"') || text.includes('\n')) {
      return `"${text.replaceAll('"', '""')}"`;
    }
    return text;
  };
  const header = columns.join(',');
  const rows = customers.map((customer) => columns.map((col) => escape(customer[col])).join(','));
  return [header, ...rows].join('\n');
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', (chunk) => {
      body += chunk;
      if (body.length > 2 * 1024 * 1024) {
        reject(new Error('Body too large'));
      }
    });
    req.on('end', () => resolve(body));
    req.on('error', reject);
  });
}

const staticTypes = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8'
};

async function serveStatic(res, pathname) {
  const safePath = pathname === '/' ? '/index.html' : pathname;
  const filePath = path.normalize(path.join(PUBLIC_DIR, safePath));
  if (!filePath.startsWith(PUBLIC_DIR)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }
  try {
    const content = await fs.readFile(filePath);
    const ext = path.extname(filePath);
    res.writeHead(200, { 'Content-Type': staticTypes[ext] || 'application/octet-stream' });
    res.end(content);
  } catch {
    const indexHtml = await fs.readFile(path.join(PUBLIC_DIR, 'index.html'));
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(indexHtml);
  }
}

async function handler(req, res) {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const { pathname } = url;

  try {
    if (req.method === 'GET' && pathname === '/api/customers') {
      const db = await readDb();
      return sendJson(res, 200, db.customers);
    }

    if (req.method === 'POST' && pathname === '/api/customers') {
      const db = await readDb();
      const payload = JSON.parse(await readBody(req) || '{}');
      const customer = normalizeCustomer(payload);
      customer.id = db.nextId++;
      customer.createdAt = customer.updatedAt;
      db.customers.push(customer);
      await writeDb(db);
      return sendJson(res, 201, customer);
    }

    if (req.method === 'PUT' && pathname.startsWith('/api/customers/')) {
      const id = Number(pathname.split('/').pop());
      const db = await readDb();
      const index = db.customers.findIndex((c) => c.id === id);
      if (index === -1) return sendJson(res, 404, { error: 'Customer not found' });
      const payload = JSON.parse(await readBody(req) || '{}');
      const updated = { ...db.customers[index], ...normalizeCustomer(payload) };
      db.customers[index] = updated;
      await writeDb(db);
      return sendJson(res, 200, updated);
    }

    if (req.method === 'DELETE' && pathname.startsWith('/api/customers/')) {
      const id = Number(pathname.split('/').pop());
      const db = await readDb();
      const filtered = db.customers.filter((c) => c.id !== id);
      if (filtered.length === db.customers.length) return sendJson(res, 404, { error: 'Customer not found' });
      db.customers = filtered;
      await writeDb(db);
      res.writeHead(204);
      return res.end();
    }

    if (req.method === 'GET' && pathname === '/api/customers/export.csv') {
      const db = await readDb();
      const csv = toCsv(db.customers);
      res.writeHead(200, {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': 'attachment; filename="customers.csv"'
      });
      return res.end(csv);
    }

    if (req.method === 'POST' && pathname === '/api/customers/import') {
      const body = JSON.parse(await readBody(req) || '{}');
      if (!body.csvText) return sendJson(res, 400, { error: 'Missing csvText' });
      const rows = parseCsv(body.csvText);
      const db = await readDb();
      const imported = [];
      rows.forEach((row) => {
        const customer = normalizeCustomer(row);
        customer.id = db.nextId++;
        customer.createdAt = customer.updatedAt;
        db.customers.push(customer);
        imported.push(customer);
      });
      await writeDb(db);
      return sendJson(res, 201, { importedCount: imported.length, imported });
    }

    return serveStatic(res, pathname);
  } catch (error) {
    return sendJson(res, 500, { error: error.message });
  }
}

function createServer() {
  return http.createServer(handler);
}

if (require.main === module) {
  createServer().listen(PORT, () => {
    console.log(`CRM app running on http://localhost:${PORT}`);
  });
}

module.exports = { createServer };
