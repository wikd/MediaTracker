import { Knex } from 'knex';

/**
 * Removes the audiobook media type entirely (including existing
 * audiobook rows and their dependent data) and adds anime support:
 * anilistId external id and a stored numberOfEpisodes count for
 * single-item anime progress tracking.
 *
 * WARNING: audiobook data deleted by this migration cannot be
 * recovered by rolling back.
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

  if (await knex.schema.hasColumn('mediaItem', 'audibleId')) {
    await knex.schema.alterTable('mediaItem', (table) => {
      table.dropUnique(['audibleId', 'mediaType']);
    });
    await knex.schema.alterTable('mediaItem', (table) => {
      table.dropColumn('audibleId');
    });
  }

  if (await knex.schema.hasColumn('mediaItem', 'audibleCountryCode')) {
    await knex.schema.alterTable('mediaItem', (table) => {
      table.dropColumn('audibleCountryCode');
    });
  }

  await knex.schema.alterTable('mediaItem', (table) => {
    table.integer('anilistId');
    table.integer('numberOfEpisodes');
    table.unique(['anilistId', 'mediaType']);
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.alterTable('mediaItem', (table) => {
    table.dropUnique(['anilistId', 'mediaType']);
    table.dropColumn('anilistId');
    table.dropColumn('numberOfEpisodes');
  });

  await knex.schema.alterTable('mediaItem', (table) => {
    table.string('audibleId');
    table.string('audibleCountryCode');
    table.unique(['audibleId', 'mediaType']);
  });
}
