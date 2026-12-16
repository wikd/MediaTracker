import { Knex } from 'knex';

/**
 * Adds cast storage for the details-page cast strip
 * (mediaItem.cast, JSON text; null = never fetched, lazy-filled
 * on details request) and episode still images for the up-next
 * episode card (episode.externalStillUrl, filled on metadata
 * refresh).
 *
 * Additive columns only. Never dropColumn here: on SQLite knex
 * rebuilds the table to drop a column, and with foreign-key
 * enforcement on the DROP TABLE fails whenever surviving items
 * have dependent rows (production incident 2026-12-15, see
 * 20261215000001_animeRemoveAudiobooks). down() therefore leaves
 * both columns in place.
 */
export async function up(knex: Knex): Promise<void> {
  if (!(await knex.schema.hasColumn('mediaItem', 'cast'))) {
    await knex.schema.alterTable('mediaItem', (table) => {
      table.text('cast');
    });
  }

  if (!(await knex.schema.hasColumn('episode', 'externalStillUrl'))) {
    await knex.schema.alterTable('episode', (table) => {
      table.string('externalStillUrl');
    });
  }
}

export async function down(): Promise<void> {
  // Columns are left in place; dropping them rebuilds the tables
  // on SQLite and fails under foreign-key enforcement (see above).
}
