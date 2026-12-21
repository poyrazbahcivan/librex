# 2. Scan normalized vectors directly

Accepted for the current catalog. Each work has 384 float32 values. At 2,403 works the contiguous matrix occupies 3,691,008 bytes before indexing overhead. An exact scan uses a dot product per work and can exclude books the reader has already logged.

For related books, rerank the nearest 60 candidates with 72% cosine similarity, 24% genre Jaccard and 4% normalized log readership. This limits the effect of popular titles and reduces matches driven by similar blurb wording. The offline job stores 13 candidates and the API exposes up to 12. This is a heuristic. The Dune check is a regression example, not a relevance benchmark.

A full rebuild is quadratic. Measure cold model startup, query latency and rebuild time separately. Revisit approximate nearest neighbors if the matrix stops fitting comfortably in memory or concurrent searches block requests. Restart after replacing all vectors at the same row count to invalidate the in-process matrix.
