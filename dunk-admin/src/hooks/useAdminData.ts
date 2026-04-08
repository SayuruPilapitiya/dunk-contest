import { useState, useEffect, useCallback } from 'react';
import { supabase } from '../lib/supabase';
import type { Database } from '../types/supabase';

type Player = Database['public']['Tables']['players']['Row'];
type Round = Database['public']['Tables']['rounds']['Row'];
type RoundPlayer = Database['public']['Tables']['round_players']['Row'];

export function useAdminData() {
  const [rounds, setRounds] = useState<Round[]>([]);
  const [players, setPlayers] = useState<Player[]>([]);
  const [roundPlayers, setRoundPlayers] = useState<RoundPlayer[]>([]);
  const [activeRoundId, setActiveRoundId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  // Stable fetch functions using useCallback so they can be safely passed to subscriptions
  const fetchRounds = useCallback(async () => {
    const { data } = await supabase.from('rounds').select('*').order('name');
    if (data) setRounds(data);
  }, []);

  const fetchPlayers = useCallback(async () => {
    const { data } = await supabase.from('players').select('*').order('name');
    if (data) setPlayers(data);
  }, []);

  const fetchRoundPlayers = useCallback(async () => {
    const { data } = await supabase.from('round_players').select('*');
    if (data) setRoundPlayers(data);
  }, []);

  useEffect(() => {
    // Initial load
    const init = async () => {
      setLoading(true);
      await Promise.all([fetchRounds(), fetchPlayers(), fetchRoundPlayers()]);
      setLoading(false);
    };
    init();

    // Use unique channel names with a timestamp to avoid conflicts across page mounts
    const ts = Date.now();

    // Subscribe to ALL postgres changes and refetch — most reliable pattern
    const roundsSub = supabase
      .channel(`rounds_ch_${ts}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'rounds' }, fetchRounds)
      .subscribe();

    const rpSub = supabase
      .channel(`rp_ch_${ts}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'round_players' }, fetchRoundPlayers)
      .subscribe();

    const playersSub = supabase
      .channel(`players_ch_${ts}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'players' }, fetchPlayers)
      .subscribe();

    return () => {
      supabase.removeChannel(roundsSub);
      supabase.removeChannel(rpSub);
      supabase.removeChannel(playersSub);
    };
  }, [fetchRounds, fetchPlayers, fetchRoundPlayers]);

  // Auto-select first round on first load
  useEffect(() => {
    if (rounds.length > 0 && !activeRoundId) {
      setActiveRoundId(rounds[0].id);
    }
  }, [rounds, activeRoundId]);

  const activeRound = rounds.find(r => r.id === activeRoundId) || null;
  const playersInActiveRound = players.filter(p =>
    roundPlayers.some(rp => rp.round_id === activeRoundId && rp.player_id === p.id)
  );

  return {
    rounds,
    players,
    activeRoundId,
    setActiveRoundId,
    activeRound,
    playersInActiveRound,
    loading,
  };
}
