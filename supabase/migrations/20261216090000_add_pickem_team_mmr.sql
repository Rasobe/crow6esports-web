-- Equipos con tag y MMR: el peak de 2v2 de cada jugador, en el mismo orden que `players`
-- (titulares y luego el suplente). Un suplente sin MMR va como null dentro del array.
-- Es aditiva: los equipos que ya existen quedan sin tag ni MMR y siguen igual.

alter table public.pickem_teams
  add column tag text check (tag is null or char_length(tag) between 1 and 6),
  add column player_mmr integer[] check (
    player_mmr is null
    or (
      cardinality(player_mmr) = jsonb_array_length(players)
      and 0 <= all (player_mmr)
      and 3000 >= all (player_mmr)
    )
  );
