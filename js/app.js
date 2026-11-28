// App controller: holds the state, loads data, and handles user actions.

const $app = document.getElementById("app");

const state = {
  user: null,        // logged-in auth user
  profile: null,     // their row in `profiles` (name + role)
  tab: "catalog",
  mode: "login",     // "login" or "signup"
  books: [], loans: [], members: [],
  search: "", category: "",
  loading: true,     // true until the first data load finishes
  sort: "title",     // title | author | category | available
  onlyAvailable: false,
};

const isLibrarian = () => state.profile?.role === "librarian";

// ---------- Rendering ----------
function render() {
  $app.innerHTML = state.user ? appView() : loginView();
  if (state.user && !state.loading) hydrateCovers();   // finds missing book covers
}

// ---------- Loading data ----------
async function loadData() {
  const [books, loans] = await Promise.all([api.getBooks(), api.getLoans()]);
  state.books = books.data || [];
  state.loans = loans.data || [];
  state.members = isLibrarian() ? (await api.getMembers()).data || [] : [];
  state.loading = false;
  render();
}

async function startSession(session) {
  state.user = session?.user ?? null;
  state.profile = null;
  if (!state.user) return render();

  state.profile = (await api.getProfile(state.user.id)).data;
  await loadData();
}

// Run a Supabase request, show the result, then refresh the data
async function perform(request, successText, button) {
  button?.classList.add("busy");               // shows a spinner on the clicked button
  const { error } = await request;
  if (error) { button?.classList.remove("busy"); return notify(error.message, true); }
  if (successText) notify(successText);
  await loadData();
}

// ---------- Form handlers ----------
async function handleAuth(form) {
  const { data, error } = state.mode === "signup"
    ? await api.signUp(form.email, form.password, form.name)
    : await api.signIn(form.email, form.password);

  if (error) return notify(error.message, true);
  if (state.mode === "signup" && !data.session) {
    notify("Account created. Check your email to confirm, then log in.");
  }
}

async function handleAddBook(form) {
  // An uploaded image wins over a pasted URL
  let coverUrl = form.cover_url || null;
  if (form.cover_file?.size) {
    if (form.cover_file.size > 2 * 1024 * 1024) return notify("Cover image must be under 2 MB.", true);
    const { url, error } = await api.uploadCover(form.cover_file);
    if (error) return notify(error.message, true);
    coverUrl = url;
  }

  const copies = Number(form.copies) || 1;
  perform(api.addBook({
    title: form.title,
    author: form.author,
    isbn: form.isbn || null,
    category: form.category || null,
    cover_url: coverUrl,
    tagline: form.tagline || null,
    total_copies: copies,
    available_copies: copies,
  }), "Book added.");
}

// ---------- Events (one listener each, using event delegation) ----------
$app.addEventListener("click", (e) => {
  const button = e.target.closest("[data-action]");
  if (!button) return;
  const { action, id, role, value } = button.dataset;

  const actions = {
    tab:    () => { state.tab = id; render(); },
    mode:   () => { state.mode = state.mode === "signup" ? "login" : "signup"; render(); },
    logout: () => api.signOut(),
    theme:  toggleTheme,
    popular: () => perform(api.setPopular(id, value === "true"), "Updated.", button),
    borrow: () => perform(api.borrowBook(Number(id)), "Book borrowed. Due in 14 days.", button),
    return: () => perform(api.returnBook(Number(id)), "Book returned.", button),
    role:   () => perform(api.setRole(id, role), "Role updated.", button),
    delete: async () => {
      if (await confirmDialog("Delete this book and its loan history?")) {
        perform(api.deleteBook(id), "Book deleted.", button);
      }
    },
  };
  actions[action]?.();
});

$app.addEventListener("submit", (e) => {
  e.preventDefault();
  const form = Object.fromEntries(new FormData(e.target));
  if (e.target.id === "authForm") handleAuth(form);
  if (e.target.id === "bookForm") handleAddBook(form);
});

const refreshCatalog = () => { document.getElementById("catalogTable").innerHTML = catalogTable(); };
$app.addEventListener("input", (e) => {
  if (e.target.id === "search") { state.search = e.target.value; refreshCatalog(); }
});
$app.addEventListener("change", (e) => {
  if (e.target.id === "category") { state.category = e.target.value; refreshCatalog(); }
  if (e.target.id === "sort") { state.sort = e.target.value; refreshCatalog(); }
  if (e.target.id === "onlyAvailable") { state.onlyAvailable = e.target.checked; refreshCatalog(); }
});

// Press "/" anywhere to jump to the search box
document.addEventListener("keydown", (e) => {
  const typing = /INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName);
  const box = document.getElementById("search");
  if (e.key === "/" && !typing && box) { e.preventDefault(); box.focus(); }
});

// ---------- Start ----------
async function init() {
  if (!isConfigured) {
    $app.innerHTML = `<main><div class="card"><h2>Connect Supabase</h2>
      <p>Open <code>js/config.js</code> and paste your project URL and publishable key.</p></div></main>`;
    return;
  }
  const { data } = await api.getSession();
  await startSession(data.session);
  api.onAuthChange((_event, session) => {
    if (session?.user?.id !== state.user?.id) startSession(session);
  });
}

init();
