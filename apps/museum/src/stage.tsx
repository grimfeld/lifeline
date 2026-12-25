import { useMemo } from "react";
import { useNavigate } from "react-router";
import { documentsOf, todayStr, useLiveQuery } from "@lifeline/core";
import type { StageArtworkEntry } from "@lifeline/parts";
import { allArtists, allArtworks, normalizeExhibition, normalizeRoom } from "./data/repo";
import { onDisplayPick } from "./domain/rules";
import { EXHIBITION, ROOM, type Exhibition, type Room } from "./domain/types";
import { exhibitionHref } from "./constants";

/**
 * Today's artwork, as Culture's stage takes it (ADR 0140): the one the On
 * display Card shows with no Exhibition chosen (the same pick), whose main
 * button opens its Exhibition. Null with nothing hanging; undefined while the
 * Museum loads.
 */
export function useMuseumStage(): StageArtworkEntry | null | undefined {
  const navigate = useNavigate();
  const data = useLiveQuery(async () => {
    const [shows, rooms, artworks, artists] = await Promise.all([documentsOf<Exhibition>(EXHIBITION), documentsOf<Room>(ROOM), allArtworks(), allArtists()]);
    return { shows: shows.map(normalizeExhibition), rooms: rooms.map(normalizeRoom), artworks, artists };
  }, []);
  const today = todayStr();
  return useMemo(() => {
    if (!data) return undefined;
    const pick = onDisplayPick(data.shows, data.rooms, data.artworks, today);
    if (!pick) return null;
    return {
      id: pick.artwork.id,
      title: pick.artwork.title,
      maker: data.artists.find((a) => a.id === pick.artwork.artistId)?.title ?? "",
      year: pick.artwork.year,
      imageUrl: pick.artwork.imageUrl,
      place: `${pick.exhibition.title} · ${pick.room.title}`,
      open: () => navigate(exhibitionHref(pick.exhibition.id)),
    };
  }, [data, today, navigate]);
}
