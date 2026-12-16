import { Knex } from 'knex';

/**
 * Adds content-rating storage for the details-page hero badge
 * (mediaItem.contentRating, e.g. "PG-13" / "TV-MA" / "M";
 * null = never fetched, lazy-filled on details request;
 * '' = fetched, provider had none).
 *
 * Additive column only. Never dropColumn here: on SQLite knex
 * rebuilds the table to drop a column, and with foreign-key
 * enforcement on the DROP TABLE fails whenever surviving items
 * have dependent rows (production incident 2026-12-15, see
 * 20261215000001_animeRemoveAudiobooks). down() therefore leaves
 * the column in place.
 */
export async function up(knex: Knex): Promise<void> {
  if (!(await knex.schema.hasColumn('mediaItem', 'contentRating'))) {
    await knex.schema.alterTable('mediaItem', (table) => {
      table.string('contentRating');
    });
  }
}

export async function down(): Promise<void> {
  // Column is left in place; dropping it rebuilds the table
  // on SQLite and fails under foreign-key enforcement (see above).
}
