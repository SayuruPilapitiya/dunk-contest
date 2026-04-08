import { useState, useEffect, useCallback } from 'react';
import { supabase } from '../lib/supabase';
import type { Database } from '../types/supabase';

type LiveScore = Database['public']['Tables']['live_scores']['Row'];
type Score = Database['public']['Tables']['scores']['Row'];

export function useLiveScoring(roundId: string | null, playerId: string | null) {
  const [liveScores, setLiveScores] = useState<LiveScore[]>([]);
  const [finalScores, setFinalScores] = useState<Score[]>([]);

  // --- Final scores (leaderboard) ---
  const fetchFinalScores = useCallback(async () => {
    if (!roundId) return;
    const { data } = await supabase
      .from('scores')
      .select('*')
      .eq('round_id', roundId);
    if (data) setFinalScores(data);
  }, [roundId]);

  useEffect(() => {
    if (!roundId) { setFinalScores([]); return; }
    fetchFinalScores();

    const ts = Date.now();
    // Subscribe to ALL scores changes (no row filter needed — we filter client-side by roundId)
    const scoreSub = supabase
      .channel(`scores_ch_${ts}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'scores' }, fetchFinalScores)
      .subscribe();

    return () => { supabase.removeChannel(scoreSub); };
  }, [roundId, fetchFinalScores]);

  // --- Live scores (current player) ---
  const fetchLiveScores = useCallback(async () => {
    if (!roundId || !playerId) { setLiveScores([]); return; }
    const { data } = await supabase
      .from('live_scores')
      .select('*')
      .eq('round_id', roundId)
      .eq('player_id', playerId);
    if (data) setLiveScores(data);
  }, [roundId, playerId]);

  useEffect(() => {
    if (!roundId || !playerId) { setLiveScores([]); return; }
    fetchLiveScores();

    const ts = Date.now();
    // Subscribe to ALL live_score changes — no row-level filter (avoids REPLICA IDENTITY issues)
    // We re-fetch and client-side filter instead, which is reliable
    const liveScoreSub = supabase
      .channel(`live_scores_ch_${ts}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'live_scores' }, fetchLiveScores)
      .subscribe();

    return () => { supabase.removeChannel(liveScoreSub); };
  }, [roundId, playerId, fetchLiveScores]);

  return { liveScores, finalScores };
}
