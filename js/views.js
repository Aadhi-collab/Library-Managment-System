// Views turn the current `state` (defined in app.js) into HTML strings.
// They never talk to Supabase and never change state.

// ---------- Helpers ----------
const esc = (text) =>
  String(text ?? "").replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

const formatDate = (date) => (date ? new Date(date).toLocaleDateString() : "");
const isOverdue = (loan) => !loan.returned_at && new Date(loan.due_at) < new Date();
const pill = (text) => `<span class="pill">${esc(text)}</span>`;

function daysLeft(loan) {
  const days = Math.ceil((new Date(loan.due_at) - new Date()) / 86400000);
  return days < 0 ? `${-days}d overdue` : days === 0 ? "Due today" : `${days}d left`;
}


function table(headers, rows, emptyText) {
  const head = headers.map((h) => `<th>${h}</th>`).join("");
  const body = rows.length
    ? rows.join("")
    : `<tr><td colspan="${headers.length}" class="muted">${emptyText}</td></tr>`;
  return `<div class="wrap"><table><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table></div>`;
}

// ---------- Login / sign up ----------
function loginView() {
  const signup = state.mode === "signup";
  return `
    <div class="auth card">
      <h1>Stacks</h1>
      <p class="muted">Library management</p>
      <form id="authForm">
        ${signup ? `<label>Full name<input name="name" required></label>` : ""}
        <label>Email<input name="email" type="email" required></label>
        <label>Password<input name="password" type="password" minlength="6" required></label>
        <button class="primary">${signup ? "Create account" : "Log in"}</button>
      </form>
      <p><button class="link" data-action="mode">
        ${signup ? "Have an account? Log in" : "New here? Create an account"}
      </button></p>
    </div>`;
}

// ---------- Main layout with tabs ----------
function appView() {
  const tabs = [["catalog", "Catalog"], ["loans", "My loans"]];
  if (isLibrarian()) tabs.push(["all", "All loans"], ["manage", "Manage"]);

  const current = tabs.some(([key]) => key === state.tab) ? state.tab : "catalog";
  const pages = {
    catalog: catalogView,
    loans: () => loansView(false),
    all: () => loansView(true),
    manage: manageView,
  };

  return `
    <header>
      <h1>Stacks</h1>
      <nav>
        ${tabs.map(([key, label]) =>
          `<button data-action="tab" data-id="${key}" class="${key === current ? "on" : ""}">${label}</button>`).join("")}
      </nav>
      <span class="muted">${esc(state.profile?.full_name)} ${pill(state.profile?.role)}</span>
      <button data-action="theme" aria-label="Toggle light or dark theme" title="Toggle theme">◐</button>
      <button data-action="logout">Log out</button>
    </header>
    <main>${state.loading ? `<div class="spinner" role="status" aria-label="Loading"></div>` : pages[current]()}</main>`;
}

// ---------- Catalog (cover grid) ----------
const catPill = (text) => `<span class="pill cat" style="--h:${hue(text)}">${esc(text)}</span>`;

const sorters = {
  title: (a, b) => a.title.localeCompare(b.title),
  author: (a, b) => a.author.localeCompare(b.author),
  category: (a, b) => (a.category ?? "").localeCompare(b.category ?? ""),
  available: (a, b) => b.available_copies - a.available_copies,
};
const sortOptions = [["title", "Title A–Z"], ["author", "Author A–Z"], ["category", "Category"], ["available", "Most available"]];

function catalogView() {
  const categories = [...new Set(state.books.map((b) => b.category).filter(Boolean))].sort();
  return `
    <div class="card">
      <div class="bar">
        <input id="search" placeholder="Search title, author or ISBN  (press /)" value="${esc(state.search)}">
        <select id="category" aria-label="Category">
          <option value="">All categories</option>
          ${categories.map((c) => `<option ${c === state.category ? "selected" : ""}>${esc(c)}</option>`).join("")}
        </select>
        <select id="sort" aria-label="Sort books">
          ${sortOptions.map(([v, label]) => `<option value="${v}" ${v === state.sort ? "selected" : ""}>${label}</option>`).join("")}
        </select>
        <label class="check"><input type="checkbox" id="onlyAvailable" ${state.onlyAvailable ? "checked" : ""}> Available only</label>
      </div>
      <div id="catalogTable">${catalogTable()}</div>
    </div>`;
}

function bookCard(b, borrowed) {
  const [c1, c2] = coverColors(b.title);
  const url = coverUrl(b);
  return `
    <article class="book">
      <div class="cover" style="--c1:${c1};--c2:${c2}">
        <img data-cover="${b.id}" alt="Cover of ${esc(b.title)}" loading="lazy" ${url ? `src="${esc(url)}"` : "hidden"}>
        <span>${esc(b.title)}</span><small>${esc(b.author)}</small>
        ${b.popular ? `<em class="badge">★ Popular</em>` : ""}
      </div>
      <div class="info">
        <h3>${esc(b.title)}</h3>
        <p class="muted">${esc(b.author)}</p>
        ${b.tagline ? `<p class="tagline">${esc(b.tagline)}</p>` : ""}
        <div class="meta">
          ${b.category ? catPill(b.category) : ""}
          <span class="stock ${b.available_copies ? "" : "out"}">${b.available_copies ? `${b.available_copies} available` : "All out"}</span>
        </div>
        ${borrowed ? pill("Borrowed")
          : `<button class="primary" data-action="borrow" data-id="${b.id}" ${b.available_copies < 1 ? "disabled" : ""}>Borrow</button>`}
      </div>
    </article>`;
}

// Separate so search, filters and sorting can refresh just this part
function catalogTable() {
  const borrowed = new Set(
    state.loans.filter((l) => l.user_id === state.user.id && !l.returned_at).map((l) => l.book_id));
  const search = state.search.toLowerCase();

  const books = state.books
    .filter((b) =>
      (!state.category || b.category === state.category) &&
      (!state.onlyAvailable || b.available_copies > 0) &&
      `${b.title} ${b.author} ${b.isbn} ${b.tagline ?? ""}`.toLowerCase().includes(search))
    .sort(sorters[state.sort]);

  const card = (b) => bookCard(b, borrowed.has(b.id));
  const popular = state.books.filter((b) => b.popular);
  const filtering = state.search || state.category || state.onlyAvailable;

  return `
    ${!filtering && popular.length
      ? `<h2 class="section">★ Popular picks</h2><div class="shelf">${popular.map(card).join("")}</div><h2 class="section">All books</h2>`
      : ""}
    ${books.length ? `<div class="books">${books.map(card).join("")}</div>` : `<p class="muted">No books match your search.</p>`}
    <p class="muted count">Showing ${books.length} of ${state.books.length} books</p>`;
}

// ---------- Loans (own loans, or everyone's for librarians) ----------
function loansView(showAll) {
  const loans = state.loans.filter((l) => showAll || l.user_id === state.user.id);
  const headers = ["Book", ...(showAll ? ["Member"] : []), "Borrowed", "Due", "Status", ""];

  const rows = loans.map((l) => `
    <tr>
      <td>${esc(l.books?.title)}</td>
      ${showAll ? `<td>${esc(l.profiles?.full_name)}</td>` : ""}
      <td>${formatDate(l.borrowed_at)}</td>
      <td class="${isOverdue(l) ? "late" : ""}">${formatDate(l.due_at)}</td>
      <td>${l.returned_at ? `Returned ${formatDate(l.returned_at)}` : `<span class="${isOverdue(l) ? "late" : ""}">${daysLeft(l)}</span>`}</td>
      <td>${l.returned_at ? "" : `<button data-action="return" data-id="${l.id}">Return</button>`}</td>
    </tr>`);

  return `
    <div class="card">
      <h2>${showAll ? "All loans" : "My loans"}</h2>
      ${table(headers, rows, "Nothing here yet. Borrow a book from the catalog.")}
    </div>`;
}

// ---------- Librarian management ----------
function manageView() {
  const out = state.loans.filter((l) => !l.returned_at).length;
  const overdue = state.loans.filter(isOverdue).length;
  const stat = (number, label) => `<div class="card"><h2>${number}</h2>${label}</div>`;

  const inventoryRows = state.books.map((b) => `
    <tr>
      <td>${esc(b.title)}<div class="muted">${esc(b.author)}</div></td>
      <td>${b.available_copies} / ${b.total_copies}</td>
      <td><button data-action="popular" data-id="${b.id}" data-value="${!b.popular}">${b.popular ? "★ Popular" : "☆ Mark popular"}</button> <button class="danger" data-action="delete" data-id="${b.id}">Delete</button></td>
    </tr>`);

  const memberRows = state.members.map((m) => {
    const newRole = m.role === "member" ? "librarian" : "member";
    return `
    <tr>
      <td>${esc(m.full_name)}</td>
      <td>${pill(m.role)}</td>
      <td>${m.id === state.user.id ? "" : `<button data-action="role" data-id="${m.id}" data-role="${newRole}">Make ${newRole}</button>`}</td>
    </tr>`;
  });

  return `
    <div class="grid stats">
      ${stat(state.books.length, "Titles")}${stat(out, "Books out")}
      ${stat(overdue, "Overdue")}${stat(state.members.length, "Members")}
    </div>
    <div class="card">
      <h2>Add a book</h2>
      <form id="bookForm" class="grid">
        <input name="title" placeholder="Title" required>
        <input name="author" placeholder="Author" required>
        <input name="isbn" placeholder="ISBN">
        <input name="category" placeholder="Category">
        <input name="tagline" placeholder="One-line description (optional)" maxlength="120">
        <input name="cover_url" placeholder="Cover image URL (optional)">
        <label class="file">Or upload a cover<input name="cover_file" type="file" accept="image/*"></label>
        <input name="copies" type="number" min="1" value="1" aria-label="Copies">
        <button class="primary">Add book</button>
      </form>
    </div>
    <div class="card"><h2>Inventory</h2>${table(["Title", "Copies", ""], inventoryRows, "No books yet.")}</div>
    <div class="card"><h2>Members</h2>${table(["Name", "Role", ""], memberRows, "No members.")}</div>`;
}
