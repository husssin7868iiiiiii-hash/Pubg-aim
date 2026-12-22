import React from 'react';
import { Award, Coins, RotateCcw, Trophy } from 'lucide-react';
import { MatchSummary } from '../game/types';

interface EndScreenProps {
  summary: MatchSummary;
  onPlayAgain: () => void;
  onReturnLobby: () => void;
}

export const EndScreen: React.FC<EndScreenProps> = ({
  summary,
  onPlayAgain,
  onReturnLobby,
}) => {
  const mins = Math.floor(summary.survivalSeconds / 60);
  const secs = summary.survivalSeconds % 60;

  return (
    <div className="fixed inset-0 z-40 bg-black/85 flex items-center justify-center p-3 sm:p-4 select-none">
      <div
        className={`max-w-lg w-full max-h-[94%] overflow-y-auto rounded-lg border p-4 sm:p-8 text-center ${
          summary.won
            ? 'bg-zinc-950 border-amber-400 shadow-[0_0_50px_rgba(245,158,11,0.35)]'
            : 'bg-zinc-950 border-white/15'
        }`}
      >
        <div className="flex justify-center mb-2.5 sm:mb-4">
          {summary.won ? (
            <div className="w-12 h-12 sm:w-16 sm:h-16 rounded-full bg-amber-500/20 border-2 border-amber-400 flex items-center justify-center">
              <Trophy className="w-6 h-6 sm:w-8 sm:h-8 text-amber-400" />
            </div>
          ) : (
            <div className="w-12 h-12 sm:w-16 sm:h-16 rounded-full bg-zinc-900 border border-white/15 flex items-center justify-center">
              <Award className="w-6 h-6 sm:w-8 sm:h-8 text-zinc-400" />
            </div>
          )}
        </div>

        <h1
          className={`font-condensed text-2xl sm:text-5xl font-extrabold uppercase tracking-wide ${
            summary.won ? 'text-amber-400' : 'text-white'
          }`}
        >
          {summary.won ? 'WINNER WINNER CHICKEN DINNER!' : 'BETTER LUCK NEXT TIME'}
        </h1>

        <p className="mt-1 sm:mt-2 text-xs sm:text-sm font-display tracking-[0.2em] text-amber-300/90 uppercase">
          PUBG AIM - By NINJA STUDIO
        </p>

        <div className="mt-2 sm:mt-3 text-xs text-zinc-400 font-mono-num">
          RANK #{summary.rank} / {summary.totalPlayers}
          {summary.killedBy ? ` · Eliminated by ${summary.killedBy}` : ''}
        </div>

        <div className="mt-3 sm:mt-6 grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-3">
          <div className="bg-zinc-900 border border-white/10 rounded p-2 sm:p-3">
            <div className="text-[10px] sm:text-[11px] text-zinc-400 uppercase">Kills</div>
            <div className="font-mono-num text-lg sm:text-xl font-bold text-white mt-0.5">
              {summary.kills}
            </div>
          </div>
          <div className="bg-zinc-900 border border-white/10 rounded p-2 sm:p-3">
            <div className="text-[10px] sm:text-[11px] text-zinc-400 uppercase">Damage</div>
            <div className="font-mono-num text-lg sm:text-xl font-bold text-white mt-0.5">
              {summary.damage}
            </div>
          </div>
          <div className="bg-zinc-900 border border-white/10 rounded p-2 sm:p-3">
            <div className="text-[10px] sm:text-[11px] text-zinc-400 uppercase">Survived</div>
            <div className="font-mono-num text-lg sm:text-xl font-bold text-white mt-0.5">
              {mins}:{secs.toString().padStart(2, '0')}
            </div>
          </div>
          <div className="bg-zinc-900 border border-amber-500/30 rounded p-2 sm:p-3">
            <div className="text-[10px] sm:text-[11px] text-amber-300 uppercase">Reward</div>
            <div className="font-mono-num text-lg sm:text-xl font-bold text-amber-400 mt-0.5 flex items-center justify-center gap-1">
              <Coins className="w-4 h-4" />
              <span>+{summary.coinsEarned}</span>
            </div>
          </div>
        </div>

        <div className="mt-2 sm:mt-3 text-xs font-mono-num text-zinc-400">
          Rank Points: {summary.rpEarned >= 0 ? `+${summary.rpEarned}` : summary.rpEarned} RP · XP: +{summary.xpEarned}
        </div>

        <div className="mt-4 sm:mt-7 flex flex-col sm:flex-row gap-2.5 sm:gap-3">
          <button
            type="button"
            onClick={onReturnLobby}
            className="flex-1 py-2.5 sm:py-3 rounded bg-zinc-900 hover:bg-zinc-800 border border-white/15 text-white font-semibold text-xs sm:text-sm uppercase tracking-wider cursor-pointer"
          >
            Return to Lobby
          </button>
          <button
            type="button"
            onClick={onPlayAgain}
            className="flex-1 py-2.5 sm:py-3 rounded bg-amber-500 hover:bg-amber-400 text-black font-display font-bold text-xs sm:text-sm uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Play Again</span>
          </button>
        </div>
      </div>
    </div>
  );
};
