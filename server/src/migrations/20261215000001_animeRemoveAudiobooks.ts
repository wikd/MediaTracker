import { Knex } from 'knex';

/**
 * Removes the audiobook media type entirely (including existing
 * audiobook rows and their dependent data) and adds anime support:
 * anilistId external id and a stored numberOfEpisodes count for
 * single-item anime progress tracking.
 *
 * WARNING: audiobook data deleted by this migration cannot be
 * recovered by rolling back.
 *
 * NOTE: the audibleId / audibleCountryCode columns are deliberately
 * NOT dropped. On SQLite, knex implements dropColumn by rebuilding
 * the table (create temp, copy, DROP TABLE mediaItem, rename), and
 * with foreign-key enforcement on (better-sqlite3's default) the
 * DROP TABLE fails whenever any surviving item has dependent rows
 * (seen, listItem, season, ...):
 *   SqliteError: DROP TABLE "mediaItem" - FOREIGN KEY constraint failed
 * That is exactly what happened in production on 2026-12-15; the
 * migration ran in a transaction, so it rolled back completely and
 * left the database in its pre-migration state. The columns are
 * unused by the code and their values are nulled below, so keeping
 * them is harmless and keeps this migration atomic. Do not "finish
 * the job" by dropping them without disabling foreign keys outside
 * a transaction.
 *
 * Every step is guarded/idempotent, so the migration is safe to
 * re-run from a partially-applied state (e.g. audiobook rows already
 * deleted, or the new columns already present).
 */
export async function up(knex: Knex): Promise<void> {
  const audiobooks = await knex('mediaItem')
    .select('id')
    .where('mediaType', 'audiobook');
  const audiobookIds = audiobooks.map((item) => item.id);

  if (audiobookIds.length > 0) {
    // No ON DELETE CASCADE on these foreign keys, so dependent rows
    // have to go first
    for (const table of [
      'seen',
      'userRating',
      'listItem',
      'progress',
      'notificationsHistory',
      'watchlist',
    ]) {
      if (await knex.schema.hasTable(table)) {
        await knex(table).whereIn('mediaItemId', audiobookIds).delete();
      }
    }

    for (const table of ['episode', 'season']) {
      if (await knex.schema.hasTable(table)) {
        await knex(table).whereIn('tvShowId', audiobookIds).delete();
      }
    }

    await knex('mediaItem').whereIn('id', audiobookIds).delete();
  }

  // Clear any leftover audible data on surviving rows; the columns
  // themselves stay (see note above).
  for (const column of ['audibleId', 'audibleCountryCode']) {
    if (await knex.schema.hasColumn('mediaItem', column)) {
      await knex('mediaItem').whereNotNull(column).update(column, null);
    }
  }

  if (!(await knex.schema.hasColumn('mediaItem', 'anilistId'))) {
    await knex.schema.alterTable('mediaItem', (table) => {
      table.integer('anilistId');
      table.unique(['anilistId', 'mediaType']);
    });
  }

  if (!(await knex.schema.hasColumn('mediaItem', 'numberOfEpisodes'))) {
    await knex.schema.alterTable('mediaItem', (table) => {
      table.integer('numberOfEpisodes');
    });
  }
}

export async function down(knex: Knex): Promise<void> {
  // anilistId / numberOfEpisodes are left in place for the same
  // reason up() keeps the audible columns: dropping them rebuilds
  // mediaItem on SQLite and fails under foreign-key enforcement.
  // Deleted audiobook data cannot be restored either way.
  if (!(await knex.schema.hasColumn('mediaItem', 'audibleId'))) {
    await knex.schema.alterTable('mediaItem', (table) => {
      table.string('audibleId');
      table.unique(['audibleId', 'mediaType']);
    });
  }

  if (!(await knex.schema.hasColumn('mediaItem', 'audibleCountryCode'))) {
    await knex.schema.alterTable('mediaItem', (table) => {
      table.string('audibleCountryCode');
    });
  }
}
