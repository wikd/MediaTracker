import { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  return knex.schema.alterTable('mediaItem', (table) => {
    table.integer('rawgId');
    table.unique(['rawgId', 'mediaType']);
  });
}

export async function down(knex: Knex): Promise<void> {
  return knex.schema.alterTable('mediaItem', (table) => {
    table.dropUnique(['rawgId', 'mediaType']);
    table.dropColumn('rawgId');
  });
}
