# 1. Keep the catalog and reading history in SQLite

Accepted for a single application host. A reading update touches progress, a journal entry and sometimes a rating. One transaction can commit them together. Foreign keys remove dependent rows on account deletion. FTS5 indexes title, author and subject with prefix matching, so the search index travels with the database.

WAL allows concurrent readers during a write. Writes still serialize, and synchronous queries occupy the Node event loop. Keep inference and network calls outside transactions. Measure busy waits, tail latency and import duration before adding write concurrency. A second writable host would require revisiting this decision.

Take backups through the SQLite backup API. A copy of the main file alone can miss committed WAL entries. Restore to a spare path and check integrity and foreign keys before a cutover.
