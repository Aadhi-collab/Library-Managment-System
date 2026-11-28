// All communication with Supabase lives here.
// Every function returns a promise that resolves to { data, error }.

const isConfigured = !SUPABASE_ANON_KEY.startsWith("YOUR_");
const db = isConfigured ? supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY) : null;

const api = {
  // --- Authentication ---
  getSession: () => db.auth.getSession(),
  onAuthChange: (callback) => db.auth.onAuthStateChange(callback),
  signIn: (email, password) => db.auth.signInWithPassword({ email, password }),
  signUp: (email, password, name) =>
    db.auth.signUp({ email, password, options: { data: { full_name: name } } }),
  signOut: () => db.auth.signOut(),

  // --- Reading data ---
  getProfile: (id) => db.from("profiles").select("*").eq("id", id).single(),
  getMembers: () => db.from("profiles").select("*").order("created_at"),
  getBooks: () => db.from("books").select("*").order("title"),
  getLoans: () =>
    db.from("loans")
      .select("*, books(title, author), profiles(full_name)")
      .order("borrowed_at", { ascending: false }),

  // --- Member actions (database functions keep stock counts correct) ---
  borrowBook: (bookId) => db.rpc("borrow_book", { p_book: bookId }),
  returnBook: (loanId) => db.rpc("return_book", { p_loan: loanId }),

  // --- Librarian actions ---
  addBook: (book) => db.from("books").insert(book),
  deleteBook: (id) => db.from("books").delete().eq("id", id),
  // Uploads an image to the "covers" bucket and resolves to { url } or { error }
  uploadCover: async (file) => {
    const ext = file.name.split(".").pop().toLowerCase();
    const path = `${crypto.randomUUID()}.${ext}`;
    const { error } = await db.storage.from("covers").upload(path, file, { contentType: file.type });
    if (error) return { error };
    return { url: db.storage.from("covers").getPublicUrl(path).data.publicUrl };
  },
  setCover: (id, url) => db.from("books").update({ cover_url: url }).eq("id", id),
  setPopular: (id, popular) => db.from("books").update({ popular }).eq("id", id),
  setRole: (id, role) => db.from("profiles").update({ role }).eq("id", id),
};
