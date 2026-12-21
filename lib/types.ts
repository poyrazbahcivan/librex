export type Status = "want" | "reading" | "read" | "dnf";
export const STATUS_LABEL: Record<Status, string> = {
  want: "Want to read",
  reading: "Reading",
  read: "Read",
  dnf: "Did not finish",
};

export type BookCard = {
  id: string;
  title: string;
  authors: string;
  cover_id: number | null;
  first_year: number | null;
  pages: number | null;
};

export type Book = BookCard & {
  subtitle: string | null;
  description: string | null;
  ol_rating_avg: number | null;
  ol_rating_count: number;
  ol_readers: number;
  genres: string[];
  subjects: string[];
  author_list: { id: string; name: string }[];
};

export type ReadingEntry = {
  is_private: number;
  work_id: string;
  status: Status;
  rating: number | null;
  progress: number;
  started_at: number | null;
  finished_at: number | null;
  review: string | null;
  review_spoiler: number;
  reflection: string | null;
  updated_at: number;
};
