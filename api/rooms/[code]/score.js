const { getSupabase } = require("../../_lib/supabase");

module.exports = async (req, res) => {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const code = String(req.query.code || "").trim().toUpperCase();
    const { player_id, player_token, points, answer } = req.body || {};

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

    if (room.status !== "playing" || room.game_state?.winner) {
      return res.status(409).json({ error: "This round has already been claimed." });
    }

    const normalize = value => String(value || "").toLowerCase().replace(/[^a-z0-9]/g, "");
    if (room.game === "rush") {
      const accepted = {
        "Name 3 fruits": ["apple","banana","orange","mango","grape","grapes","strawberry","watermelon","pineapple","peach","pear","kiwi","lemon","cherry","papaya","guava"],
        "Name 3 kitchen items": ["spoon","fork","knife","plate","bowl","cup","pan","pot","oven","fridge","kettle","toaster","whisk","spatula","mug","blender"],
        "Name 3 animals": ["cat","dog","lion","tiger","elephant","giraffe","zebra","monkey","bear","rabbit","horse","cow","sheep","fox","wolf","panda"],
        "Name 3 red things": ["apple","tomato","rose","strawberry","fire truck","heart","cherry","ruby","stop sign","ladybug","pepper","lipstick"],
        "Name 3 things that fly": ["bird","plane","airplane","helicopter","butterfly","bee","mosquito","eagle","kite","drone","bat","parrot"]
      };
      const valid = [...new Set((Array.isArray(answer) ? answer : []).map(x => String(x).trim().toLowerCase()))]
        .filter(x => (accepted[room.game_state?.question?.prompt] || []).includes(x));
      if (valid.length < 3) return res.status(400).json({ error: "Submit three valid answers to win this round." });
    } else if (normalize(answer) !== normalize(room.game_state?.question?.answer)) {
      return res.status(400).json({ error: "That answer is not correct yet." });
    }

    const winner = { player_id: player.id, name: null, points, claimed_at: new Date().toISOString() };
    const lockedState = { ...(room.game_state || {}), winner };

    // Compare-and-set the room state: only the first correct submission can lock this round.
    const { data: lockedRoom, error: lockError } = await db
      .from("rooms")
      .update({ game_state: lockedState, updated_at: new Date().toISOString() })
      .eq("id", room.id)
      .eq("status", "playing")
      .eq("game_state->>started_at", String(room.game_state?.started_at || ""))
      .is("game_state->winner", null)
      .select("id, code, status, game, game_state, created_at, updated_at")
      .maybeSingle();

    if (lockError) throw lockError;
    if (!lockedRoom) {
      return res.status(409).json({ error: "This round has already been claimed." });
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
        ...lockedRoom,
        game_id: lockedRoom.game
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
