const crypto = require("crypto");
const { getSupabase } = require("../_lib/supabase");

module.exports = async (req, res) => {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const { name } = req.body || {};

    if (!name || typeof name !== "string" || !name.trim()) {
      return res.status(400).json({ error: "Host name is required." });
    }

    const db = getSupabase();

    const hostToken = crypto.randomBytes(32).toString("hex");
    const playerToken = crypto.randomBytes(32).toString("hex");
    const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    const code = Array.from({ length: 6 }, () =>
      alphabet[crypto.randomInt(0, alphabet.length)]
    ).join("");

    const { data: room, error: roomError } = await db
      .from("rooms")
      .insert({
        code,
        host_token: hostToken,
        status: "lobby",
        game_state: {}
      })
      .select("id, code, status, game, game_state, created_at, updated_at")
      .single();

    if (roomError) throw roomError;

    const { data: player, error: playerError } = await db
      .from("players")
      .insert({
        room_id: room.id,
        name: name.trim(),
        session_token: playerToken,
        is_host: true
      })
      .select("id")
      .single();

    if (playerError) {
      await db.from("rooms").delete().eq("id", room.id);
      throw playerError;
    }

    const publicPlayer = {
      id: player.id,
      name: name.trim(),
      score: 0,
      is_host: true,
      last_seen_at: new Date().toISOString(),
      created_at: new Date().toISOString()
    };

    return res.status(201).json({
      room: {
        ...room,
        game_id: room.game
      },
      players: [publicPlayer],
      player_id: player.id,
      player_token: playerToken,
      host_token: hostToken
    });

  } catch (error) {
    console.error("Room creation error:", error);
    return res.status(500).json({
      error: "Could not create party. Please try again."
    });
  }
};
