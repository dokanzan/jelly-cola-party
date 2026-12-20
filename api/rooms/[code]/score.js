const { getSupabase } = require("../../_lib/supabase");

module.exports = async (req, res) => {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const code = String(req.query.code || "").trim().toUpperCase();
    const { player_id, player_token, points } = req.body || {};

    if (!code || !player_id || !player_token) {
      return res.status(400).json({ error: "Missing player information." });
    }

    if (!Number.isInteger(points) || points < 0 || points > 1000) {
      return res.status(400).json({ error: "Invalid points value." });
    }

    const db = getSupabase();

    const { data: room, error: roomError } = await db
      .from("rooms")
      .select("id, code, status, game, game_state, created_at, updated_at")
      .eq("code", code)
      .maybeSingle();

    if (roomError) throw roomError;

    if (!room) {
      return res.status(404).json({ error: "Room not found." });
    }

    const { data: player, error: playerError } = await db
      .from("players")
      .select("id, score")
      .eq("id", player_id)
      .eq("room_id", room.id)
      .eq("session_token", player_token)
      .maybeSingle();

    if (playerError) throw playerError;

    if (!player) {
      return res.status(401).json({ error: "Invalid player session." });
    }

    const { error: updateError } = await db
      .from("players")
      .update({ score: player.score + points })
      .eq("id", player.id);

    if (updateError) throw updateError;

    const { data: players, error: playersError } = await db
      .from("players")
      .select("id, name, score, is_host, last_seen_at, created_at")
      .eq("room_id", room.id)
      .order("created_at", { ascending: true });

    if (playersError) throw playersError;

    return res.status(200).json({
      room: {
        ...room,
        game_id: room.game
      },
      players
    });

  } catch (error) {
    console.error("Score update error:", error);
    return res.status(500).json({
      error: "Could not update the score."
    });
  }
};
