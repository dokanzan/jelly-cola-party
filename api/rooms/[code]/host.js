const { getSupabase } = require("../../_lib/supabase");

module.exports = async (req, res) => {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const code = String(req.query.code || "").trim().toUpperCase();
    const { host_token, command, game_id, game_state } = req.body || {};

    if (!code || !host_token || !command) {
      return res.status(400).json({ error: "Missing required information." });
    }

    const db = getSupabase();

    const { data: room, error: roomError } = await db
      .from("rooms")
      .select("id, code, host_token, status, game, game_state")
      .eq("code", code)
      .maybeSingle();

    if (roomError) throw roomError;

    if (!room) {
      return res.status(404).json({ error: "Room not found." });
    }

    if (room.host_token !== host_token) {
      return res.status(401).json({ error: "Invalid host credentials." });
    }

    let updates = {};

    if (command === "start") {
      const allowedGames = ["word", "emoji", "mystery", "rush"];

      if (!allowedGames.includes(game_id)) {
        return res.status(400).json({ error: "Invalid game selection." });
      }

      if (!game_state || typeof game_state !== "object" || Array.isArray(game_state)) {
        return res.status(400).json({ error: "Invalid game state." });
      }

      // Store an absent winner key until someone wins. The score endpoint uses
      // IS NULL as its compare-and-set guard; JSON null is not SQL NULL.
      const cleanGameState = { ...game_state };
      if (cleanGameState.winner == null) delete cleanGameState.winner;

      updates = {
        status: "playing",
        game: game_id,
        game_state: cleanGameState
      };

    } else if (command === "select") {
      updates = {
        status: "lobby",
        game: null,
        game_state: {}
      };

    } else if (command === "results") {
      updates = {
        status: "results"
      };

    } else {
      return res.status(400).json({ error: "Unknown host command." });
    }

    updates.updated_at = new Date().toISOString();

    const { data: updatedRoom, error: updateError } = await db
      .from("rooms")
      .update(updates)
      .eq("id", room.id)
      .select("id, code, status, game, game_state, created_at, updated_at")
      .single();

    if (updateError) throw updateError;

    const { data: players, error: playersError } = await db
      .from("players")
      .select("id, name, score, is_host, last_seen_at, created_at")
      .eq("room_id", room.id)
      .order("created_at", { ascending: true });

    if (playersError) throw playersError;

    return res.status(200).json({
      room: {
        ...updatedRoom,
        game_id: updatedRoom.game
      },
      players
    });

  } catch (error) {
    console.error("Host command error:", error);
    return res.status(500).json({
      error: "Could not update the game."
    });
  }
};
