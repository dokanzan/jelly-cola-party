const crypto = require("crypto");
const { getSupabase } = require("../_lib/supabase");

module.exports = async (req, res) => {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const { name, code } = req.body || {};

    if (!name || typeof name !== "string" || !name.trim()) {
      return res.status(400).json({ error: "Please enter your name." });
    }

    if (!code || typeof code !== "string") {
      return res.status(400).json({ error: "Please enter a room code." });
    }

    const db = getSupabase();
    const roomCode = code.trim().toUpperCase();

    const { data: room, error: roomError } = await db
      .from("rooms")
      .select("id, code, status, game, game_state, created_at, updated_at")
      .eq("code", roomCode)
      .maybeSingle();

    if (roomError) throw roomError;

    if (!room) {
      return res.status(404).json({ error: "Room not found. Check the code." });
    }

    const playerToken = crypto.randomBytes(32).toString("hex");

    const { data: player, error: playerError } = await db
      .from("players")
      .insert({
        room_id: room.id,
        name: name.trim(),
        session_token: playerToken,
        is_host: false
      })
      .select("id")
      .single();

    if (playerError) throw playerError;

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
      players,
      player_id: player.id,
      player_token: playerToken
    });

  } catch (error) {
    console.error("Join room error:", error);
    return res.status(500).json({
      error: "Could not join party. Please try again."
    });
  }
};
