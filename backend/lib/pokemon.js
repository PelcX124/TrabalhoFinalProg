import { statColumns } from '../config.js';
import { attributeTotal, getRarity } from '../gameRules.js';

const columns = Object.entries(statColumns);

//Converte os dados do pokemon para um formato de objeto mais bonitinho

export function serializePokemon(row) {
    const pokemon = {
        id: row.id, name: row.name, slug: row.slug, types: row.types,
        stats: Object.fromEntries(columns.map(([key, column]) => [key, row[column]])),
        legendary: row.legendary,
        mythical: row.mythical,
        sprites: { normal: row.sprite_normal, shiny: row.sprite_shiny, art: row.sprite_art, shinyArt: row.sprite_shiny_art }
    };
    const totalStats = attributeTotal(pokemon);
    return { ...pokemon, totalStats, rarity: getRarity(pokemon, totalStats) };
}
