// ---- Store Owner page: orders, products, reviews ----
import {
  app, db, isConfigured, CATEGORIES, SUBCATEGORIES, SUBCATEGORY_SHORT, categoryLabel, escapeHtml, formatPrice, formatDate, orderCode,
  phoneHash, purchaseKey, sortProducts, stars,
} from './store.js?v=2';
import {
  getAuth, signInWithEmailAndPassword, onAuthStateChanged, signOut, sendPasswordResetEmail,
  EmailAuthProvider, reauthenticateWithCredential, updatePassword,
} from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-auth.js';
import { getFunctions, httpsCallable } from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-functions.js';
import {
  collection, doc, getDoc, onSnapshot, query, orderBy, addDoc, updateDoc, deleteDoc, setDoc,
  writeBatch, serverTimestamp,
} from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-firestore.js';
import { SEED_PRODUCTS } from './catalogue-seed.js';

const root = document.getElementById('app');
const state = {
  tab: 'orders',
  orderFilter: 'active',
  orders: [],
  products: [],
  reviews: [],
  feedback: [],
  notificationEmails: [],
  admins: [],
  editingId: null,
  formImage: '',
  search: '',
  catFilter: 'all',
  subFilter: 'all',
};
let unsubscribers = [];
let productListDirty = false;
let manageAdminsCall;

const ORDER_FILTERS = {
  active: { label: 'To do', test: (o) => o.status === 'pending' || o.status === 'confirmed' },
  pending: { label: 'New', test: (o) => o.status === 'pending' },
  confirmed: { label: 'Approved', test: (o) => o.status === 'confirmed' },
  delivered: { label: 'Delivered', test: (o) => o.status === 'delivered' },
  unpaid: { label: 'Unpaid', test: (o) => !o.paid && o.status !== 'cancelled' },
  cancelled: { label: 'Cancelled', test: (o) => o.status === 'cancelled' },
  all: { label: 'All', test: () => true },
};
const STATUS_LABELS = { pending: 'New', confirmed: 'Approved', delivered: 'Delivered', cancelled: 'Cancelled' };

if (!isConfigured) {
  root.innerHTML = `
    <div class="panel notice">
      <h2>Connect the database first</h2>
      <p>This page needs a Firebase project. Follow <strong>README → Store backend setup</strong>, then paste your project's config into <code>assets/js/firebase-config.js</code>.</p>
    </div>`;
} else {
  const auth = getAuth(app);
  manageAdminsCall = httpsCallable(getFunctions(app, 'us-central1'), 'manageAdmins');
  document.getElementById('signOutBtn').addEventListener('click', () => signOut(auth));
  setupPasswordChange(auth);
  onAuthStateChanged(auth, (user) => onUser(auth, user));
}

async function onUser(auth, user) {
  unsubscribers.forEach((u) => u());
  unsubscribers = [];
  const who = document.getElementById('who');

  if (!user) {
    who.hidden = true;
    renderLogin(auth);
    return;
  }

  who.hidden = false;
  document.getElementById('whoEmail').textContent = user.email;
  root.innerHTML = '<p class="empty">Checking access…</p>';

  let isAdmin = false;
  try {
    isAdmin = (await getDoc(doc(db, 'admins', user.uid))).exists();
  } catch (err) {
    console.error(err);
  }
  if (!isAdmin) {
    root.innerHTML = `
      <div class="panel notice">
        <h2>This account isn't a store owner yet</h2>
        <p>In Firebase console → Firestore Database, create a collection called <code>admins</code> and add a document whose ID is:</p>
        <p><code>${escapeHtml(user.uid)}</code></p>
        <p>Give it any field (e.g. <code>name</code> = <code>DelicateStones</code>), then reload this page. If you've already done that, check that the rules from <code>firestore.rules</code> are published.</p>
      </div>`;
    return;
  }

  renderDashboard();
  unsubscribers.push(
    onSnapshot(query(collection(db, 'orders'), orderBy('createdAt', 'desc')), (snap) => {
      state.orders = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      renderOrders();
    }, (err) => showListenError('orderList', err)),
    onSnapshot(collection(db, 'products'), (snap) => {
      state.products = sortProducts(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
      renderProducts();
      renderOrders();
    }, (err) => showListenError('prodList', err)),
    onSnapshot(query(collection(db, 'feedback'), orderBy('createdAt', 'desc')), (snap) => {
      state.feedback = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      renderFeedback();
    }, (err) => showListenError('fbList', err)),
    onSnapshot(collection(db, 'reviews'), (snap) => {
      state.reviews = snap.docs.map((d) => ({ id: d.id, ...d.data() }))
        .sort((a, b) => {
          const aTime = a.createdAt && typeof a.createdAt.toMillis === 'function' ? a.createdAt.toMillis() : 0;
          const bTime = b.createdAt && typeof b.createdAt.toMillis === 'function' ? b.createdAt.toMillis() : 0;
          return bTime - aTime;
        });
      renderReviews();
      renderFeedback();
    }, (err) => {
      showListenError('revList', err);
      showListenError('fbList', err);
    }),
    onSnapshot(doc(db, 'settings', 'orderNotifications'), (snap) => {
      const emails = snap.exists() ? snap.data().emails : [];
      state.notificationEmails = Array.isArray(emails) ? emails : [];
      renderNotificationSettings();
    }, showNotificationSettingsError),
  );
}

function setupPasswordChange(auth) {
  const dialog = document.getElementById('changePasswordDialog');
  const form = document.getElementById('changePasswordForm');
  const errorEl = document.getElementById('changePasswordError');
  const successEl = document.getElementById('changePasswordSuccess');
  const submit = form.querySelector('button[type="submit"]');

  document.getElementById('changePasswordBtn').addEventListener('click', () => {
    form.reset();
    errorEl.hidden = true;
    successEl.hidden = true;
    dialog.showModal();
  });
  document.getElementById('cancelPasswordChange').addEventListener('click', () => dialog.close());
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    errorEl.hidden = true;
    successEl.hidden = true;

    const user = auth.currentUser;
    const { currentPassword, newPassword, confirmPassword } = Object.fromEntries(new FormData(form).entries());
    if (!user || !user.email) {
      errorEl.textContent = 'Your sign-in session has expired. Sign in again and retry.';
      errorEl.hidden = false;
      return;
    }
    if (newPassword.length < 6) {
      errorEl.textContent = 'The new password must be at least 6 characters.';
      errorEl.hidden = false;
      return;
    }
    if (newPassword !== confirmPassword) {
      errorEl.textContent = 'The new passwords do not match.';
      errorEl.hidden = false;
      return;
    }

    submit.disabled = true;
    try {
      const credential = EmailAuthProvider.credential(user.email, currentPassword);
      await reauthenticateWithCredential(user, credential);
      await updatePassword(user, newPassword);
      form.reset();
      successEl.textContent = 'Password updated successfully.';
      successEl.hidden = false;
    } catch (err) {
      errorEl.textContent = err.code === 'auth/invalid-credential' || err.code === 'auth/wrong-password'
        ? 'The current password is incorrect.'
        : err.code === 'auth/weak-password'
          ? 'Choose a stronger password.'
          : 'Could not update the password: ' + (err.code || err.message);
      errorEl.hidden = false;
    } finally {
      submit.disabled = false;
    }
  });
}

function showNotificationSettingsError(err) {
  console.error(err);
  const status = document.getElementById('notificationSettingsError');
  if (status) {
    status.textContent = 'Could not load notification settings. Check that the updated Firestore rules are published.';
    status.hidden = false;
  }
}

function renderNotificationSettings() {
  const input = document.getElementById('notificationEmails');
  if (input && document.activeElement !== input) input.value = state.notificationEmails.join('\n');
}

function showAdminManagementMessage(message, isError) {
  const error = document.getElementById('adminManagementError');
  const success = document.getElementById('adminManagementSuccess');
  if (!error || !success) return;
  error.hidden = true;
  success.hidden = true;
  const target = isError ? error : success;
  target.textContent = message;
  target.hidden = false;
}

function adminManagementErrorMessage(err, fallback) {
  if (err.message && !/^internal(?:\s+\[.*\])?$/i.test(err.message)) return err.message;
  return `${fallback} The admin-management function may not be deployed or configured yet.`;
}

async function refreshAdminList() {
  const list = document.getElementById('adminList');
  if (!list) return;
  list.innerHTML = '<p class="empty">Loading admin accounts…</p>';
  try {
    const { data } = await manageAdminsCall({ action: 'list' });
    state.admins = data.administrators;
    const currentUser = getAuth(app).currentUser;
    const currentUid = currentUser ? currentUser.uid : '';
    list.innerHTML = state.admins.length ? state.admins.map((administrator) => `
      <article class="order order-head">
        <span>${escapeHtml(administrator.email)}${administrator.uid === currentUid ? ' · You' : ''}</span>
        <button type="button" class="btn btn-danger" data-remove-admin="${escapeHtml(administrator.uid)}" ${administrator.uid === currentUid ? 'disabled' : ''}>
          ${administrator.uid === currentUid ? 'Current admin' : 'Remove'}
        </button>
      </article>`).join('') : '<p class="empty">No admin accounts were found.</p>';
  } catch (err) {
    console.error(err);
    list.innerHTML = '<p class="empty">Could not load admin accounts.</p>';
    showAdminManagementMessage(adminManagementErrorMessage(err, 'Could not load admin accounts.'), true);
  }
}

function setupAdminManagement() {
  const form = document.getElementById('adminForm');
  const list = document.getElementById('adminList');
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const email = form.elements.email.value.trim();
    if (!window.confirm(`Approve admin access for ${email}? A new Firebase account will be created if needed, and a password setup link will be emailed.`)) return;
    const submit = form.querySelector('button[type="submit"]');
    submit.disabled = true;
    try {
      const { data } = await manageAdminsCall({ action: 'approveInvite', email });
      form.reset();
      const message = data.status === 'already-admin'
        ? 'That account already has admin access.'
        : data.createdAccount
          ? 'Approval complete. The Firebase account was created and a password setup link was emailed.'
          : 'Approval complete. Admin access was granted and a password setup link was emailed.';
      showAdminManagementMessage(message, false);
      await refreshAdminList();
    } catch (err) {
      console.error(err);
      showAdminManagementMessage(adminManagementErrorMessage(err, 'Could not approve this invitation.'), true);
    } finally {
      submit.disabled = false;
    }
  });

  list.addEventListener('click', async (event) => {
    const button = event.target.closest('[data-remove-admin]');
    if (!button || !window.confirm('Remove admin access for this account?')) return;
    button.disabled = true;
    try {
      await manageAdminsCall({ action: 'revoke', uid: button.dataset.removeAdmin });
      showAdminManagementMessage('Admin access removed.', false);
      await refreshAdminList();
    } catch (err) {
      console.error(err);
      showAdminManagementMessage(adminManagementErrorMessage(err, 'Could not remove admin access.'), true);
      button.disabled = false;
    }
  });

}

async function saveNotificationEmails(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const input = document.getElementById('notificationEmails');
  const error = document.getElementById('notificationSettingsError');
  const success = document.getElementById('notificationSettingsSuccess');
  const submit = form.querySelector('button[type="submit"]');
  const emails = input.value.split(/\r?\n/).map((value) => value.trim()).filter(Boolean);
  const uniqueEmails = [...new Map(emails.map((email) => [email.toLowerCase(), email])).values()];

  error.hidden = true;
  success.hidden = true;
  if (uniqueEmails.length > 50) {
    error.textContent = 'Add no more than 50 email addresses.';
    error.hidden = false;
    return;
  }
  if (uniqueEmails.some((email) => !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) {
    error.textContent = 'Check the email addresses and try again. Enter one address per line.';
    error.hidden = false;
    return;
  }

  submit.disabled = true;
  try {
    await setDoc(doc(db, 'settings', 'orderNotifications'), {
      emails: uniqueEmails,
      updatedAt: serverTimestamp(),
    });
    state.notificationEmails = uniqueEmails;
    success.textContent = uniqueEmails.length
      ? 'Notification email addresses saved.'
      : 'Notification emails disabled. Add an address to receive new-order alerts.';
    success.hidden = false;
  } catch (err) {
    console.error(err);
    error.textContent = 'Could not save email addresses: ' + (err.code || err.message);
    error.hidden = false;
  } finally {
    submit.disabled = false;
  }
}

function showListenError(id, err) {
  console.error(err);
  const el = document.getElementById(id);
  if (el) el.innerHTML = '<p class="ds-error">Could not load this list. Check your connection and that firestore.rules is published.</p>';
}

// ---------- Login ----------
function renderLogin(auth) {
  root.innerHTML = `
    <form class="panel ds-form login" id="loginForm" novalidate>
      <h2>Store owner sign in</h2>
      <label>Email<input name="email" type="email" autocomplete="username" required></label>
      <label>Password<input name="password" type="password" autocomplete="current-password" required></label>
      <p class="ds-error" id="loginError" hidden></p>
      <p class="ds-success" id="loginNote" hidden></p>
      <button type="submit" class="btn btn-solid btn-block">Sign in</button>
      <button type="button" class="link-btn back-link" id="forgotBtn">Forgot password?</button>
    </form>`;
  const form = document.getElementById('loginForm');
  const errorEl = document.getElementById('loginError');
  const noteEl = document.getElementById('loginNote');

  document.getElementById('forgotBtn').addEventListener('click', async (e) => {
    const email = form.email.value.trim();
    errorEl.hidden = true;
    noteEl.hidden = true;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      errorEl.textContent = 'Type your email address above first, then tap "Forgot password?" again.';
      errorEl.hidden = false;
      form.email.focus();
      return;
    }
    e.target.disabled = true;
    try {
      await sendPasswordResetEmail(auth, email);
      // Firebase doesn't reveal whether the address has an account, so the message is the same either way.
      noteEl.textContent = `If ${email} is a store owner account, a password reset link is on its way. Check the inbox (and spam folder), set a new password, then sign in here.`;
      noteEl.hidden = false;
    } catch (err) {
      errorEl.textContent = err.code === 'auth/too-many-requests'
        ? 'Too many attempts. Please wait a few minutes and try again.'
        : 'Could not send the reset email: ' + (err.code || err.message);
      errorEl.hidden = false;
    }
    e.target.disabled = false;
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(form).entries());
    const btn = form.querySelector('button[type="submit"]');
    btn.disabled = true;
    errorEl.hidden = true;
    noteEl.hidden = true;
    try {
      await signInWithEmailAndPassword(auth, f.email.trim(), f.password);
    } catch (err) {
      errorEl.textContent = err.code === 'auth/invalid-credential' || err.code === 'auth/wrong-password' || err.code === 'auth/user-not-found'
        ? 'Wrong email or password.'
        : 'Could not sign in: ' + (err.code || err.message);
      errorEl.hidden = false;
      btn.disabled = false;
    }
  });
}

// ---------- Dashboard shell ----------
function renderDashboard() {
  root.innerHTML = `
    <nav class="tabs" role="tablist">
      <button type="button" data-tab="orders" class="active">Orders <span class="tab-count" id="pendingCount" hidden></span></button>
      <button type="button" data-tab="products">Products</button>
      <button type="button" data-tab="feedback">Reviews to approve <span class="tab-count" id="fbCount" hidden></span></button>
      <button type="button" data-tab="reviews">Reviews</button>
      <button type="button" data-tab="notifications">Order emails</button>
      <button type="button" data-tab="admins">Admins</button>
    </nav>

    <section id="tab-orders">
      <div class="chips" id="orderChips"></div>
      <div class="orders" id="orderList"><p class="empty">Loading orders…</p></div>
    </section>

    <section id="tab-products" hidden>
      <div class="prod-layout">
        <form class="panel ds-form prod-form" id="prodForm" novalidate>
          <h3 id="prodFormTitle">Add a new piece</h3>
          <label>Name<input name="name" required maxlength="120"></label>
          <div class="row2">
            <label>Category<select name="category">
              ${Object.entries(CATEGORIES).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}
            </select></label>
            <label>Price (Rs.)<input name="price" type="number" min="0" step="1" placeholder="e.g. 1200"></label>
          </div>
          <label id="subField" hidden>Type<select name="subcategory"></select></label>
          <label id="piecesField" hidden>Number of pieces<input name="pieces" type="number" min="1" step="1" placeholder="e.g. 3"></label>
          <label>Description<textarea name="description" rows="4" maxlength="1000"></textarea></label>
          <label>Photo<input name="photo" type="file" accept="image/*"></label>
          <label>…or image path / URL<input name="imageUrl" placeholder="./assets/Items/Bracelets/…jpeg"></label>
          <img class="img-preview" id="imgPreview" alt="" hidden>
          <label class="check"><input name="visible" type="checkbox" checked> Show on the website</label>
          <p class="ds-error" id="prodError" hidden></p>
          <button type="submit" class="btn btn-solid btn-block" id="prodSubmit">Add piece</button>
          <button type="button" class="link-btn back-link" id="prodCancel" hidden>Cancel editing</button>
        </form>
        <div>
          <div id="importBanner"></div>
          <div class="prod-toolbar">
            <span id="prodCount"></span>
            <input type="search" id="prodSearch" placeholder="Search pieces…" aria-label="Search pieces">
          </div>
          <div class="chips" id="prodChips"></div>
          <div class="prod-list" id="prodList"><p class="empty">Loading products…</p></div>
        </div>
      </div>
    </section>

    <section id="tab-feedback" hidden>
      <div class="rev-list" id="fbList"><p class="empty">Loading feedback…</p></div>
    </section>

    <section id="tab-reviews" hidden>
      <div class="rev-list" id="revList"><p class="empty">Loading reviews…</p></div>
    </section>

    <section id="tab-notifications" hidden>
      <div class="panel">
        <h2>Order email notifications</h2>
        <p>Enter one recipient address per line. Each address receives a summary when a new order is placed. Leave the list empty to turn off email alerts.</p>
        <form class="ds-form" id="notificationSettingsForm">
          <label>Email addresses<textarea id="notificationEmails" rows="6" autocomplete="off" placeholder="orders@example.com"></textarea></label>
          <p class="ds-error" id="notificationSettingsError" hidden></p>
          <p class="ds-success" id="notificationSettingsSuccess" hidden></p>
          <button type="submit" class="btn btn-solid">Save email addresses</button>
        </form>
      </div>
    </section>

    <section id="tab-admins" hidden>
      <div class="panel">
        <h2>Admin access</h2>
        <p>Entering an email and confirming approval creates a Firebase account if needed, grants admin access, and emails a secure password setup link. Only an existing admin can approve an invitation.</p>
        <form class="ds-form" id="adminForm">
          <label>New admin email<input name="email" type="email" autocomplete="off" required></label>
          <p class="ds-error" id="adminManagementError" hidden></p>
          <p class="ds-success" id="adminManagementSuccess" hidden></p>
          <button type="submit" class="btn btn-solid">Approve &amp; create account</button>
        </form>
      </div>
      <div class="orders" id="adminList"><p class="empty">Loading admin accounts…</p></div>
    </section>
  `;

  root.querySelector('.tabs').addEventListener('click', (e) => {
    const b = e.target.closest('[data-tab]');
    if (!b) return;
    state.tab = b.dataset.tab;
    root.querySelectorAll('.tabs button').forEach((x) => x.classList.toggle('active', x === b));
    ['orders', 'products', 'feedback', 'reviews', 'notifications', 'admins'].forEach((t) => { document.getElementById('tab-' + t).hidden = t !== state.tab; });
    if (state.tab === 'admins') refreshAdminList();
  });

  document.getElementById('orderChips').addEventListener('click', (e) => {
    const b = e.target.closest('[data-filter]');
    if (!b) return;
    state.orderFilter = b.dataset.filter;
    renderOrders();
  });
  document.getElementById('orderList').addEventListener('click', onOrderAction);

  setupProductForm();
  const list = document.getElementById('prodList');
  list.addEventListener('click', onProductAction);
  list.addEventListener('change', onPriceChange);
  list.addEventListener('change', onPiecesChange);
  list.addEventListener('change', onSubChange);
  list.addEventListener('change', onCatChange);
  list.addEventListener('focusout', () => {
    setTimeout(() => {
      if (productListDirty && !list.contains(document.activeElement)) renderProducts();
    }, 0);
  });
  document.getElementById('prodChips').addEventListener('click', (e) => {
    const c = e.target.closest('[data-cat-filter]');
    const sf = e.target.closest('[data-sub-filter]');
    if (c) { state.catFilter = c.dataset.catFilter; state.subFilter = 'all'; }
    else if (sf) state.subFilter = sf.dataset.subFilter;
    else return;
    renderProducts();
  });
  document.getElementById('prodSearch').addEventListener('input', (e) => {
    state.search = e.target.value.trim().toLowerCase();
    renderProducts();
  });
  document.getElementById('revList').addEventListener('click', onReviewAction);
  document.getElementById('fbList').addEventListener('click', onFeedbackAction);
  document.getElementById('fbList').addEventListener('click', onReviewAction);
  document.getElementById('notificationSettingsForm').addEventListener('submit', saveNotificationEmails);
  renderNotificationSettings();
  setupAdminManagement();
}

// ---------- Orders ----------
function renderOrders() {
  const list = document.getElementById('orderList');
  if (!list) return;

  const pending = state.orders.filter((o) => o.status === 'pending').length;
  const countEl = document.getElementById('pendingCount');
  countEl.textContent = pending;
  countEl.hidden = pending === 0;
  document.title = (pending ? `(${pending}) ` : '') + 'Store Owner — DelicateStones';

  document.getElementById('orderChips').innerHTML = Object.entries(ORDER_FILTERS).map(([key, f]) => {
    const n = state.orders.filter(f.test).length;
    return `<button type="button" data-filter="${key}" class="${key === state.orderFilter ? 'active' : ''}">${f.label} (${n})</button>`;
  }).join('');

  const shown = state.orders.filter(ORDER_FILTERS[state.orderFilter].test);
  list.innerHTML = shown.length
    ? shown.map(orderHtml).join('')
    : '<p class="empty">No orders here.</p>';
}

function orderHtml(o) {
  const products = new Map(state.products.map((p) => [p.id, p]));
  const open = o.status === 'pending' || o.status === 'confirmed';
  const items = Array.isArray(o.items) ? o.items : [];
  const itemsSum = items.reduce((s, i) => s + (Number(i.price) || 0) * (Number(i.qty) || 0), 0);

  const rows = items.map((i) => {
    const current = products.get(i.productId);
    const warn = open && current && current.price !== i.price
      ? `<span class="warn">Catalogue price is ${current.price ? formatPrice(current.price) : 'not set'}</span>` : '';
    return `<tr><td>${Number(i.qty)} × ${escapeHtml(i.name)}${warn}</td><td>${formatPrice(i.price * i.qty)}</td></tr>`;
  }).join('');
  const totalWarn = itemsSum !== o.total ? `<span class="warn">Items add up to ${formatPrice(itemsSum)}</span>` : '';

  const act = (name, label, cls = 'btn-ghost') => `<button type="button" class="btn ${cls}" data-act="${name}" data-id="${o.id}">${label}</button>`;
  const actions = [
    o.status === 'pending' && act('approve', 'Approve order', 'btn-solid'),
    o.status === 'confirmed' && act('deliver', 'Mark delivered', 'btn-solid'),
    o.status !== 'cancelled' && (o.paid ? act('unpaid', 'Mark unpaid') : act('paid', 'Mark paid')),
    open && act('cancel', 'Cancel', 'btn-danger'),
    o.status === 'cancelled' && act('restore', 'Restore'),
  ].filter(Boolean).join('');

  return `
    <article class="order">
      <div class="order-head">
        <div class="order-code">#${orderCode(o.id)}<span class="order-date">${formatDate(o.createdAt)}${o.createdAt ? ', ' + o.createdAt.toDate().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) : ''}</span></div>
        <div class="badges">
          <span class="badge b-${o.status}">${STATUS_LABELS[o.status] || escapeHtml(o.status)}</span>
          ${o.status !== 'cancelled' ? `<span class="badge ${o.paid ? 'b-paid' : 'b-unpaid'}">${o.paid ? 'Paid' : 'Unpaid'}</span>` : ''}
          <span class="badge b-method">${o.paymentMethod === 'online' ? 'Online payment' : 'Cash on delivery'}</span>
        </div>
      </div>
      <div class="order-grid">
        <div class="order-cust">
          <strong>${escapeHtml(o.customerName)}</strong>
          <a href="https://wa.me/${escapeHtml(o.phone)}" target="_blank" rel="noopener">+${escapeHtml(o.phone)} · WhatsApp</a>
          <span>${escapeHtml(o.address)}</span>
          <span>${escapeHtml(o.city)}</span>
          ${o.notes ? `<div class="order-notes">“${escapeHtml(o.notes)}”</div>` : ''}
        </div>
        <table class="order-items">
          ${rows}
          <tr class="total"><td>Total${totalWarn}</td><td>${formatPrice(o.total)}</td></tr>
        </table>
      </div>
      ${actions ? `<div class="order-actions">${actions}</div>` : ''}
    </article>`;
}

async function onOrderAction(e) {
  const b = e.target.closest('[data-act]');
  if (!b) return;
  const o = state.orders.find((x) => x.id === b.dataset.id);
  if (!o) return;
  const ref = doc(db, 'orders', o.id);
  const code = '#' + orderCode(o.id);

  b.disabled = true;
  try {
    switch (b.dataset.act) {
      case 'approve':
        await updateDoc(ref, { status: 'confirmed', confirmedAt: serverTimestamp() });
        break;
      case 'deliver':
        if (!confirm(`Mark order ${code} as delivered?\n\n${o.customerName} will then be able to review these pieces.`)) break;
        await markDelivered(o);
        break;
      case 'paid':
        await updateDoc(ref, { paid: true, paidAt: serverTimestamp() });
        break;
      case 'unpaid':
        await updateDoc(ref, { paid: false, paidAt: null });
        break;
      case 'cancel':
        if (!confirm(`Cancel order ${code}?`)) break;
        await updateDoc(ref, { status: 'cancelled', cancelledAt: serverTimestamp() });
        break;
      case 'restore':
        await updateDoc(ref, { status: 'pending', cancelledAt: null });
        break;
    }
  } catch (err) {
    console.error(err);
    alert('That change could not be saved: ' + (err.code || err.message));
  }
  b.disabled = false;
}

// Delivery unlocks reviews: one purchases/{phoneHash_productId} record per piece.
async function markDelivered(o) {
  const hash = await phoneHash(o.phone);
  const batch = writeBatch(db);
  batch.update(doc(db, 'orders', o.id), { status: 'delivered', deliveredAt: serverTimestamp() });
  const seen = new Set();
  for (const item of o.items) {
    if (seen.has(item.productId)) continue;
    seen.add(item.productId);
    batch.set(doc(db, 'purchases', purchaseKey(hash, item.productId)), {
      productId: item.productId,
      productName: item.name,
      orderId: o.id,
      createdAt: serverTimestamp(),
    });
  }
  await batch.commit();
}

// ---------- Products ----------
function renderProducts() {
  const list = document.getElementById('prodList');
  if (!list) return;
  if (list.contains(document.activeElement)) {
    productListDirty = true;
    return;
  }
  productListDirty = false;

  const all = state.products;
  const unpriced = all.filter((p) => !(p.price > 0)).length;
  const untyped = all.filter((p) => SUBCATEGORIES[p.category] && !SUBCATEGORY_SHORT[p.subcategory]).length;
  document.getElementById('prodCount').textContent =
    `${all.length} piece${all.length === 1 ? '' : 's'}` +
    (unpriced ? ` · ${unpriced} without a price (not buyable yet)` : '') +
    (untyped ? ` · ${untyped} not marked single/grouped` : '');

  document.getElementById('importBanner').innerHTML = all.length === 0 ? `
    <div class="import-banner">
      <span>The database has no products yet. Import the ${SEED_PRODUCTS.length} pieces from the original site, then set their prices.</span>
      <button type="button" class="btn btn-solid" id="importBtn">Import starter catalogue</button>
    </div>` : '';
  const importBtn = document.getElementById('importBtn');
  if (importBtn) importBtn.onclick = importSeed;

  const q = state.search;
  const cat = state.catFilter;
  const sub = SUBCATEGORIES[cat] ? state.subFilter : 'all';

  const count = (fn) => all.filter(fn).length;
  const chip = (attr, val, label, n, on) =>
    `<button type="button" ${attr}="${val}" class="${on ? 'active' : ''}">${escapeHtml(label)} (${n})</button>`;
  let chips = chip('data-cat-filter', 'all', 'All', all.length, cat === 'all') +
    Object.entries(CATEGORIES).map(([k, v]) => chip('data-cat-filter', k, v, count((p) => p.category === k), cat === k)).join('');
  if (SUBCATEGORIES[cat]) {
    chips += '<span class="chip-break"></span>' +
      chip('data-sub-filter', 'all', 'All ' + CATEGORIES[cat], count((p) => p.category === cat), sub === 'all') +
      Object.entries(SUBCATEGORIES[cat]).map(([k, v]) =>
        chip('data-sub-filter', k, v, count((p) => p.category === cat && p.subcategory === k), sub === k)).join('');
  }
  document.getElementById('prodChips').innerHTML = chips;

  const shown = all.filter((p) =>
    (cat === 'all' || p.category === cat) &&
    (sub === 'all' || p.subcategory === sub) &&
    (!q || (p.name + ' ' + categoryLabel(p)).toLowerCase().includes(q)));

  const where = cat === 'all' ? ''
    : (sub !== 'all' ? SUBCATEGORIES[cat][sub] : CATEGORIES[cat]);
  const addBar = cat === 'all' ? '' : `
    <div class="add-bar">
      <button type="button" class="btn btn-solid" data-add-cat="${cat}" data-add-sub="${sub === 'all' ? '' : sub}">+ Add a piece to ${escapeHtml(where)}</button>
    </div>`;

  list.innerHTML = addBar + (shown.length ? shown.map(rowHtml).join('')
    : `<p class="empty">${all.length ? 'Nothing here yet.' : 'No products yet.'}</p>`);
}

function rowHtml(p) {
  return `
    <div class="prod-row ${p.visible === false ? 'hidden-prod' : ''}">
      <img src="${escapeHtml(p.image)}" alt="">
      <div>
        <div class="prod-name">${escapeHtml(p.name)}</div>
        <div class="prod-cat">${catSelectHtml(p)}${SUBCATEGORIES[p.category] ? subSelectHtml(p) : ''}${p.subcategory === 'grouped' ? piecesHtml(p) : ''}${p.visible === false ? ' · hidden' : ''}</div>
      </div>
      <label class="price-edit">Rs.
        <input type="number" min="0" step="1" data-price="${escapeHtml(p.id)}" value="${p.price > 0 ? p.price : ''}" class="${p.price > 0 ? '' : 'need'}" aria-label="Price for ${escapeHtml(p.name)}">
      </label>
      <div class="prod-btns">
        <button type="button" class="btn btn-ghost" data-edit="${escapeHtml(p.id)}">Edit details</button>
        <button type="button" class="btn btn-ghost" data-toggle="${escapeHtml(p.id)}">${p.visible === false ? 'Show' : 'Hide'}</button>
        <button type="button" class="btn btn-danger" data-delete="${escapeHtml(p.id)}">Delete</button>
      </div>
    </div>`;
}

function piecesHtml(p) {
  const ok = Number(p.pieces) > 0;
  return `<label class="pieces-edit"><input type="number" min="1" step="1" data-pieces="${escapeHtml(p.id)}" value="${ok ? p.pieces : ''}" class="${ok ? '' : 'need'}" aria-label="Number of pieces: ${escapeHtml(p.name)}"> pieces</label>`;
}

async function onPiecesChange(e) {
  const input = e.target.closest('[data-pieces]');
  if (!input) return;
  const n = Math.round(Number(input.value));
  const pieces = input.value !== '' && Number.isFinite(n) && n > 0 ? n : null;
  input.classList.toggle('need', !pieces);
  try {
    await updateDoc(doc(db, 'products', input.dataset.pieces), { pieces });
  } catch (err) {
    console.error(err);
    alert('Could not be saved: ' + (err.code || err.message));
  }
}

function subOptions(category, selected) {
  const set = SUBCATEGORY_SHORT[selected] ? selected : '';
  return `<option value="" ${set ? '' : 'selected'}>Choose…</option>` +
    Object.entries(SUBCATEGORIES[category]).map(([k, v]) =>
      `<option value="${k}" ${k === set ? 'selected' : ''}>${v}</option>`).join('');
}

function subSelectHtml(p) {
  const set = Boolean(SUBCATEGORY_SHORT[p.subcategory]);
  return `<select class="sub-edit ${set ? '' : 'need'}" data-sub="${escapeHtml(p.id)}" aria-label="Single or grouped: ${escapeHtml(p.name)}">${subOptions(p.category, p.subcategory)}</select>`;
}

function catSelectHtml(p) {
  return `<select class="sub-edit cat-edit" data-cat="${escapeHtml(p.id)}" aria-label="Category: ${escapeHtml(p.name)}">` +
    Object.entries(CATEGORIES).map(([k, v]) => `<option value="${k}" ${k === p.category ? 'selected' : ''}>${v}</option>`).join('') +
    '</select>';
}

// Moving a piece to another category: keep its single/grouped type only if the new category has one.
async function onCatChange(e) {
  const select = e.target.closest('[data-cat]');
  if (!select) return;
  const p = state.products.find((x) => x.id === select.dataset.cat);
  if (!p) return;
  const category = select.value;
  const subcategory = SUBCATEGORIES[category] && SUBCATEGORY_SHORT[p.subcategory] ? p.subcategory : null;
  try {
    await updateDoc(doc(db, 'products', p.id), { category, subcategory, updatedAt: serverTimestamp() });
    select.blur();
  } catch (err) {
    console.error(err);
    alert('Could not be moved: ' + (err.code || err.message));
    select.value = p.category;
  }
}

async function onSubChange(e) {
  const select = e.target.closest('[data-sub]');
  if (!select) return;
  select.classList.toggle('need', !select.value);
  try {
    await updateDoc(doc(db, 'products', select.dataset.sub), { subcategory: select.value || null });
  } catch (err) {
    console.error(err);
    alert('Could not be saved: ' + (err.code || err.message));
  }
}

async function importSeed() {
  const btn = document.getElementById('importBtn');
  btn.disabled = true;
  btn.textContent = 'Importing…';
  try {
    const batch = writeBatch(db);
    for (const s of SEED_PRODUCTS) {
      batch.set(doc(db, 'products', s.id), {
        name: s.name, category: s.category, subcategory: s.subcategory, description: s.description, image: s.image,
        price: null, visible: true, sortOrder: s.sortOrder, createdAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (err) {
    console.error(err);
    alert('Import failed: ' + (err.code || err.message));
    btn.disabled = false;
    btn.textContent = 'Import starter catalogue';
  }
}

function parsePrice(value) {
  const n = Math.round(Number(value));
  return value !== '' && Number.isFinite(n) && n > 0 ? n : null;
}

async function onPriceChange(e) {
  const input = e.target.closest('[data-price]');
  if (!input) return;
  const price = parsePrice(input.value);
  input.classList.toggle('need', !price);
  try {
    await updateDoc(doc(db, 'products', input.dataset.price), { price });
    const tick = document.createElement('span');
    tick.className = 'saved';
    tick.textContent = 'Saved';
    input.after(tick);
    setTimeout(() => tick.remove(), 1500);
  } catch (err) {
    console.error(err);
    alert('Price could not be saved: ' + (err.code || err.message));
  }
}

function addToSection(cat, sub) {
  resetProductForm();
  const form = document.getElementById('prodForm');
  form.category.value = cat;
  syncSubField(form, sub);
  form.scrollIntoView({ behavior: 'smooth', block: 'start' });
  form.elements.name.focus({ preventScroll: true });
}

async function onProductAction(e) {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.dataset.addCat) {
    e.preventDefault(); // don't toggle the section
    addToSection(b.dataset.addCat, b.dataset.addSub);
    return;
  }
  const id = b.dataset.edit || b.dataset.toggle || b.dataset.delete;
  const p = state.products.find((x) => x.id === id);
  if (!p) return;

  if (b.dataset.edit) {
    startEditing(p);
    return;
  }
  try {
    if (b.dataset.toggle) {
      await updateDoc(doc(db, 'products', p.id), { visible: p.visible === false });
    } else if (b.dataset.delete) {
      if (!confirm(`Delete "${p.name}"? This can't be undone. (Tip: "Hide" removes it from the site but keeps it here.)`)) return;
      await deleteDoc(doc(db, 'products', p.id));
      if (state.editingId === p.id) resetProductForm();
    }
  } catch (err) {
    console.error(err);
    alert('That change could not be saved: ' + (err.code || err.message));
  }
}

function setupProductForm() {
  const form = document.getElementById('prodForm');
  const preview = document.getElementById('imgPreview');

  form.photo.addEventListener('change', async () => {
    const file = form.photo.files[0];
    if (!file) return;
    try {
      state.formImage = await resizeImage(file);
      form.imageUrl.value = '';
      preview.src = state.formImage;
      preview.hidden = false;
    } catch (err) {
      showProdError(err.message);
    }
  });
  let previewTimer;
  form.imageUrl.addEventListener('input', () => {
    state.formImage = form.imageUrl.value.trim();
    form.photo.value = '';
    clearTimeout(previewTimer);
    previewTimer = setTimeout(() => {
      preview.src = state.formImage;
      preview.hidden = !state.formImage;
    }, 600);
  });
  document.getElementById('prodCancel').addEventListener('click', resetProductForm);
  form.category.addEventListener('change', () => syncSubField(form, form.subcategory.value));
  form.subcategory.addEventListener('change', () => syncPiecesField(form));
  syncSubField(form, '');

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const hasSubs = Boolean(SUBCATEGORIES[form.category.value]);
    const data = {
      name: form.elements.name.value.trim(),
      category: form.category.value,
      subcategory: hasSubs ? (form.subcategory.value || null) : null,
      price: parsePrice(form.price.value),
      pieces: hasSubs && form.subcategory.value === 'grouped' ? parsePieces(form.pieces.value) : null,
      description: form.description.value.trim(),
      image: state.formImage,
      visible: form.visible.checked,
    };
    if (!data.name) return showProdError('Please give the piece a name.');
    if (hasSubs && !data.subcategory) return showProdError('Please choose whether it is single or grouped.');
    if (!data.image) return showProdError('Please add a photo or an image path.');

    const submit = document.getElementById('prodSubmit');
    submit.disabled = true;
    document.getElementById('prodError').hidden = true;
    try {
      if (state.editingId) {
        await updateDoc(doc(db, 'products', state.editingId), { ...data, updatedAt: serverTimestamp() });
      } else {
        const minSort = state.products.reduce((m, p) => Math.min(m, p.sortOrder ?? 0), 0);
        await addDoc(collection(db, 'products'), { ...data, sortOrder: minSort - 1, createdAt: serverTimestamp() });
      }
      resetProductForm();
    } catch (err) {
      console.error(err);
      showProdError('Could not save: ' + (err.code || err.message));
    }
    submit.disabled = false;
  });
}

// The Type (single / grouped) dropdown only appears for categories that have sub-categories.
function syncSubField(form, selected) {
  const subs = SUBCATEGORIES[form.category.value];
  document.getElementById('subField').hidden = !subs;
  form.subcategory.innerHTML = subs ? subOptions(form.category.value, selected) : '';
  syncPiecesField(form);
}

function syncPiecesField(form) {
  document.getElementById('piecesField').hidden = !(SUBCATEGORIES[form.category.value] && form.subcategory.value === 'grouped');
}

function parsePieces(value) {
  const n = Math.round(Number(value));
  return value !== '' && Number.isFinite(n) && n > 0 ? n : null;
}

function showProdError(msg) {
  const el = document.getElementById('prodError');
  el.textContent = msg;
  el.hidden = false;
}

function startEditing(p) {
  const form = document.getElementById('prodForm');
  state.editingId = p.id;
  state.formImage = p.image || '';
  form.elements.name.value = p.name || '';
  form.category.value = p.category || 'bracelet';
  syncSubField(form, p.subcategory);
  form.price.value = p.price > 0 ? p.price : '';
  form.pieces.value = p.pieces > 0 ? p.pieces : '';
  form.description.value = p.description || '';
  form.photo.value = '';
  form.imageUrl.value = state.formImage.startsWith('data:') ? '' : state.formImage;
  form.imageUrl.placeholder = state.formImage.startsWith('data:') ? '(uploaded photo — choose a new one to replace it)' : './assets/Items/Bracelets/…jpeg';
  form.visible.checked = p.visible !== false;
  const preview = document.getElementById('imgPreview');
  preview.src = state.formImage;
  preview.hidden = !state.formImage;
  document.getElementById('prodFormTitle').textContent = 'Edit piece';
  document.getElementById('prodSubmit').textContent = 'Save changes';
  document.getElementById('prodCancel').hidden = false;
  document.getElementById('prodError').hidden = true;
  form.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function resetProductForm() {
  const form = document.getElementById('prodForm');
  form.reset();
  syncSubField(form, '');
  state.editingId = null;
  state.formImage = '';
  form.imageUrl.placeholder = './assets/Items/Bracelets/…jpeg';
  document.getElementById('imgPreview').hidden = true;
  document.getElementById('prodFormTitle').textContent = 'Add a new piece';
  document.getElementById('prodSubmit').textContent = 'Add piece';
  document.getElementById('prodCancel').hidden = true;
  document.getElementById('prodError').hidden = true;
}

// Photos are stored inside the product record (free Firebase plan has no file storage),
// so they're shrunk to a small JPEG first.
function resizeImage(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      let size = 800;
      let quality = 0.82;
      let out;
      do {
        const scale = Math.min(1, size / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
        out = canvas.toDataURL('image/jpeg', quality);
        size = Math.round(size * 0.8);
        quality = Math.max(0.5, quality - 0.08);
      } while (out.length > 600000 && size > 200);
      resolve(out);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("That photo couldn't be read. Try a JPEG or PNG."));
    };
    img.src = url;
  });
}

// ---------- Reviews ----------
function renderReviews() {
  const list = document.getElementById('revList');
  if (!list) return;
  list.innerHTML = state.reviews.length ? state.reviews.map((r) => `
    <div class="rev">
      <div>
        <span class="badge ${r.approved === true ? 'b-paid' : 'b-pending'}">${r.approved === true ? 'Published' : 'Waiting for approval'}</span>
        <div class="rating-stars">${stars(r.rating)}</div>
        <p>${escapeHtml(r.text)}</p>
        <div class="rev-meta">${escapeHtml(r.name)} · ${escapeHtml(r.productName)} · ${formatDate(r.createdAt)}</div>
      </div>
      <div class="prod-btns">
        <button type="button" class="btn ${r.approved === true ? 'btn-ghost' : 'btn-solid'}" data-review-toggle="${escapeHtml(r.id)}">${r.approved === true ? 'Hide' : 'Approve'}</button>
        <button type="button" class="btn btn-danger" data-delete-review="${escapeHtml(r.id)}">Delete</button>
      </div>
    </div>`).join('') : '<p class="empty">No reviews yet. Customers can review a piece once you mark their order as delivered.</p>';
}

async function onReviewAction(e) {
  const toggle = e.target.closest('[data-review-toggle]');
  if (toggle) {
    const review = state.reviews.find((item) => item.id === toggle.dataset.reviewToggle);
    if (!review) return;
    try {
      await updateDoc(doc(db, 'reviews', review.id), { approved: review.approved !== true });
    } catch (err) {
      console.error(err);
      alert('Could not update review approval: ' + (err.code || err.message));
    }
    return;
  }

  const b = e.target.closest('[data-delete-review]');
  if (!b || !confirm('Delete this review?')) return;
  try {
    await deleteDoc(doc(db, 'reviews', b.dataset.deleteReview));
  } catch (err) {
    alert('Could not delete: ' + (err.code || err.message));
  }
}

// ---------- Feedback (moderation) ----------
function renderFeedback() {
  const list = document.getElementById('fbList');
  if (!list) return;
  const pendingReviews = state.reviews.filter((review) => review.approved !== true);
  const waiting = pendingReviews.length + state.feedback.filter((f) => !f.approved).length;
  const countEl = document.getElementById('fbCount');
  countEl.textContent = waiting;
  countEl.hidden = waiting === 0;

  const reviewEntries = pendingReviews.map((review) => `
    <div class="rev">
      <div>
        <span class="badge b-pending">Verified product review · Waiting for approval</span>
        <div class="rating-stars">${stars(review.rating)}</div>
        <p>${escapeHtml(review.text)}</p>
        <div class="rev-meta">${escapeHtml(review.name)} · ${escapeHtml(review.productName)} · ${formatDate(review.createdAt)}</div>
      </div>
      <button type="button" class="btn btn-solid" data-review-toggle="${escapeHtml(review.id)}">Approve</button>
    </div>`).join('');

  // Waiting for approval first, then approved feedback.
  const sorted = [...state.feedback.filter((f) => !f.approved), ...state.feedback.filter((f) => f.approved)];
  const feedbackEntries = sorted.map((f) => `
    <div class="rev">
      <div>
        <span class="badge ${f.approved ? 'b-paid' : 'b-pending'}">${f.approved ? 'Showing on site' : 'Waiting for approval'}</span>
        <p>${escapeHtml(f.text)}</p>
        <div class="rev-meta">${escapeHtml(f.name)} · ${escapeHtml(f.productName)} · ${formatDate(f.createdAt)}</div>
      </div>
      <div class="prod-btns">
        <button type="button" class="btn ${f.approved ? 'btn-ghost' : 'btn-solid'}" data-fb-toggle="${escapeHtml(f.id)}">${f.approved ? 'Hide' : 'Approve'}</button>
        <button type="button" class="btn btn-danger" data-fb-delete="${escapeHtml(f.id)}">Delete</button>
      </div>
    </div>`).join('');
  list.innerHTML = reviewEntries + feedbackEntries || '<p class="empty">No reviews are waiting. Customer text feedback will appear here when submitted.</p>';
}

async function onFeedbackAction(e) {
  const b = e.target.closest('[data-fb-toggle], [data-fb-delete]');
  if (!b) return;
  try {
    if (b.dataset.fbToggle) {
      const f = state.feedback.find((x) => x.id === b.dataset.fbToggle);
      if (f) await updateDoc(doc(db, 'feedback', f.id), { approved: !f.approved });
    } else if (confirm('Delete this feedback?')) {
      await deleteDoc(doc(db, 'feedback', b.dataset.fbDelete));
    }
  } catch (err) {
    console.error(err);
    alert('That change could not be saved: ' + (err.code || err.message));
  }
}
