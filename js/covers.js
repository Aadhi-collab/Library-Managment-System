// Book covers. Order of preference:
//   1. cover_url saved in the database
//   2. cover found on Open Library (remembered in this browser)
//   3. a colorful generated cover (always sits underneath as the fallback)

// ---------- Generated cover colors, based on the title ----------
const hash = (text) => [...text].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
const hue = (text) => hash(text) % 360;
const coverColors = (title) => [`hsl(${hue(title)} 55% 36%)`, `hsl(${(hue(title) + 45) % 360} 60% 20%)`];

// ---------- Cover lookup ----------
const coverCache = (() => {
  try { return JSON.parse(localStorage.getItem("covers") || "{}"); } catch { return {}; }
})();
const saveCoverCache = () => { try { localStorage.setItem("covers", JSON.stringify(coverCache)); } catch {} };

const coverUrl = (book) => book.cover_url || coverCache[book.id] || "";

// Returns a URL, null (no cover exists) or undefined (network problem, try later)
async function lookupCover(book) {
  const attempts = [
    `title=${encodeURIComponent(book.title)}&author=${encodeURIComponent(book.author)}`,
    `q=${encodeURIComponent(book.title + " " + book.author)}`,
  ];
  try {
    for (const query of attempts) {
      const res = await fetch(`https://openlibrary.org/search.json?${query}&limit=5&fields=cover_i`);
      const hit = (await res.json()).docs?.find((d) => d.cover_i);
      if (hit) return `https://covers.openlibrary.org/b/id/${hit.cover_i}-L.jpg`;
    }
    return null;
  } catch {
    return undefined;
  }
}

// Fills in missing covers in the background, 4 at a time
let findingCovers = false;
async function hydrateCovers() {
  const queue = state.books.filter((b) => !coverUrl(b) && coverCache[b.id] === undefined);
  if (findingCovers || !queue.length) return;
  findingCovers = true;

  const worker = async () => {
    while (queue.length) {
      const book = queue.shift();
      const url = await lookupCover(book);
      if (url === undefined) continue;
      coverCache[book.id] = url;
      if (!url) continue;
      document.querySelectorAll(`img[data-cover="${book.id}"]`).forEach((img) => { img.src = url; img.hidden = false; });
      if (isLibrarian()) api.setCover(book.id, url);      // save for everyone
    }
  };
  await Promise.all([worker(), worker(), worker(), worker()]);
  saveCoverCache();
  findingCovers = false;
}

// A cover image that fails to load just hides itself, revealing the generated cover
document.addEventListener("error", (e) => {
  if (e.target.tagName === "IMG" && e.target.dataset.cover) e.target.hidden = true;
}, true);
