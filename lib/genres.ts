// Curated browse genres. `query` is the Open Library subject used to seed the catalog.
export type Genre = { slug: string; name: string; query: string; group: "fiction" | "nonfiction"; match: RegExp };

export const GENRES: Genre[] = [
  { slug: "fantasy", name: "Fantasy", query: "fantasy", group: "fiction", match: /fantasy|magic|wizard|dragons/ },
  { slug: "science-fiction", name: "Science fiction", query: "science fiction", group: "fiction", match: /science fiction|space|robots|time travel|aliens/ },
  { slug: "mystery", name: "Mystery", query: "mystery", group: "fiction", match: /mystery|detective|murder|\bcrime\b/ },
  { slug: "thriller", name: "Thriller", query: "thrillers", group: "fiction", match: /thriller|suspense|espionage/ },
  { slug: "horror", name: "Horror", query: "horror", group: "fiction", match: /horror|ghost|vampire|supernatural/ },
  { slug: "romance", name: "Romance", query: "romance", group: "fiction", match: /romance|love stories/ },
  { slug: "historical-fiction", name: "Historical fiction", query: "historical fiction", group: "fiction", match: /historical fiction|history.*fiction/ },
  { slug: "literary-fiction", name: "Literary fiction", query: "literary fiction", group: "fiction", match: /literary fiction|psychological fiction|domestic fiction/ },
  { slug: "classics", name: "Classics", query: "classic literature", group: "fiction", match: /\bclassics?\b(?! (rock|cars?|music))|literary classics/i },
  { slug: "young-adult", name: "Young adult", query: "young adult fiction", group: "fiction", match: /young adult|juvenile fiction|teen/ },
  { slug: "graphic-novels", name: "Graphic novels", query: "graphic novels", group: "fiction", match: /graphic novel|comic|manga/ },
  { slug: "dystopian", name: "Dystopian", query: "dystopias", group: "fiction", match: /dystopi|totalitarian|thoughtcrime|newspeak/ },
  { slug: "short-stories", name: "Short stories", query: "short stories", group: "fiction", match: /short stories/ },
  { slug: "poetry", name: "Poetry", query: "poetry", group: "fiction", match: /poetry|poems/ },
  { slug: "humor", name: "Humor", query: "humor", group: "fiction", match: /humor|humorous|comedy/ },
  { slug: "biography", name: "Biography", query: "biography", group: "nonfiction", match: /biography|biographies/ },
  { slug: "memoir", name: "Memoir", query: "autobiography", group: "nonfiction", match: /autobiography|memoir/ },
  { slug: "history", name: "History", query: "history", group: "nonfiction", match: /^history|history$|world war|civilization|ancient/ },
  { slug: "science", name: "Science", query: "popular science", group: "nonfiction", match: /popular science|^science(?![ -]?fiction)|evolution|cosmology|biology/ },
  { slug: "physics", name: "Physics", query: "physics", group: "nonfiction", match: /physics|quantum|relativity/ },
  { slug: "mathematics", name: "Mathematics", query: "mathematics", group: "nonfiction", match: /mathematic|algebra|geometry|calculus/ },
  { slug: "computers", name: "Computers", query: "computer science", group: "nonfiction", match: /computer|algorithm|artificial intelligence|machine learning/ },
  { slug: "programming", name: "Programming", query: "computer programming", group: "nonfiction", match: /programming|software|python|javascript|coding/ },
  { slug: "engineering", name: "Engineering", query: "engineering", group: "nonfiction", match: /engineering|electronics|electric|mechanical/ },
  { slug: "technology", name: "Technology", query: "technology", group: "nonfiction", match: /technology|internet|innovation/ },
  { slug: "philosophy", name: "Philosophy", query: "philosophy", group: "nonfiction", match: /philosophy|ethics|stoic/ },
  { slug: "psychology", name: "Psychology", query: "psychology", group: "nonfiction", match: /psychology|cognitive|behavior/ },
  { slug: "economics", name: "Economics", query: "economics", group: "nonfiction", match: /economics|economy|finance/ },
  { slug: "business", name: "Business", query: "business", group: "nonfiction", match: /business|management|entrepreneur|success/ },
  { slug: "self-help", name: "Self-help", query: "self-help", group: "nonfiction", match: /self-help|self-actualization|personal development|habit|success/ },
  { slug: "politics", name: "Politics", query: "politics and government", group: "nonfiction", match: /politic|government|democracy/ },
  { slug: "nature", name: "Nature", query: "nature", group: "nonfiction", match: /nature|natural history|animals|ecology|environment/ },
  { slug: "travel", name: "Travel", query: "travel", group: "nonfiction", match: /travel|voyages/ },
  { slug: "art", name: "Art", query: "art", group: "nonfiction", match: /^art|painting|artists|design/ },
  { slug: "cooking", name: "Cooking", query: "cooking", group: "nonfiction", match: /cooking|cookbook|recipes|food/ },
];

export const GENRE_BY_SLUG = new Map(GENRES.map((g) => [g.slug, g]));

export function genresFor(subjects: string[], seededFrom?: string): string[] {
  const out = new Set<string>();
  for (const g of GENRES) if (subjects.some((s) => g.match.test(s))) out.add(g.slug);
  // A novel tagged "ecology" or "history" is still a novel: drop nonfiction genres from fiction.
  const fiction = [...out].some((slug) => GENRE_BY_SLUG.get(slug)?.group === "fiction");
  if (fiction) for (const slug of [...out]) if (GENRE_BY_SLUG.get(slug)?.group === "nonfiction") out.delete(slug);
  if (seededFrom && out.size === 0) out.add(seededFrom);
  return [...out].slice(0, 5);
}
