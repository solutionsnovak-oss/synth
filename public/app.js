const customersBody = document.getElementById('customersBody');
const dialog = document.getElementById('customerDialog');
const form = document.getElementById('customerForm');
const addBtn = document.getElementById('addBtn');
const cancelBtn = document.getElementById('cancelBtn');
const exportBtn = document.getElementById('exportBtn');
const importInput = document.getElementById('importInput');
const dialogTitle = document.getElementById('dialogTitle');

let customers = [];
let editingId = null;

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function renderCustomers() {
  if (customers.length === 0) {
    customersBody.innerHTML = '<tr><td colspan="7"><small>Zatiaľ nemáte žiadnych zákazníkov.</small></td></tr>';
    return;
  }

  customersBody.innerHTML = customers
    .map(
      (customer) => `
      <tr>
        <td>${escapeHtml(customer.firstName)} ${escapeHtml(customer.lastName)}</td>
        <td>${escapeHtml(customer.company)}</td>
        <td>${escapeHtml(customer.email)}</td>
        <td>${escapeHtml(customer.phone)}</td>
        <td>${escapeHtml(customer.status)}</td>
        <td>${escapeHtml(customer.notes)}</td>
        <td class="actions-cell">
          <button class="secondary" onclick="openEdit(${customer.id})">Upraviť</button>
          <button onclick="removeCustomer(${customer.id})">Vymazať</button>
        </td>
      </tr>
    `
    )
    .join('');
}

async function loadCustomers() {
  const res = await fetch('/api/customers');
  customers = await res.json();
  renderCustomers();
}

function openCreate() {
  editingId = null;
  dialogTitle.textContent = 'Nový zákazník';
  form.reset();
  dialog.showModal();
}

window.openEdit = (id) => {
  const customer = customers.find((c) => c.id === id);
  if (!customer) return;

  editingId = id;
  dialogTitle.textContent = `Upraviť: ${customer.firstName} ${customer.lastName}`;
  for (const [key, value] of Object.entries(customer)) {
    if (form.elements[key]) {
      form.elements[key].value = value ?? '';
    }
  }
  dialog.showModal();
};

window.removeCustomer = async (id) => {
  if (!window.confirm('Naozaj chcete vymazať zákazníka?')) return;
  await fetch(`/api/customers/${id}`, { method: 'DELETE' });
  await loadCustomers();
};

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const payload = Object.fromEntries(new FormData(form).entries());

  await fetch(editingId === null ? '/api/customers' : `/api/customers/${editingId}`, {
    method: editingId === null ? 'POST' : 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });

  dialog.close();
  await loadCustomers();
});

addBtn.addEventListener('click', openCreate);
cancelBtn.addEventListener('click', () => dialog.close());

exportBtn.addEventListener('click', () => {
  window.location.href = '/api/customers/export.csv';
});

importInput.addEventListener('change', async () => {
  const file = importInput.files?.[0];
  if (!file) return;
  const csvText = await file.text();

  await fetch('/api/customers/import', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ csvText })
  });

  importInput.value = '';
  await loadCustomers();
});

loadCustomers();
