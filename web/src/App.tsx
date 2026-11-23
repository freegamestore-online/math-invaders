import { GameShell, GameTopbar, useGameSounds } from "@freegamestore/games";
import { useCallback, useEffect, useRef, useState } from "react";
import { startGame, type GameControls } from "./game";
import { useHighScore } from "./hooks/useHighScore";

// The React layer is thin on purpose: it owns the SDK shell + the score readout,
// and hands the <canvas> to KAPLAY, which owns the game loop, rendering, input,
// physics and collisions. All the game logic lives in ./game.ts — see how short
// a full playable game is when the engine does the heavy lifting.
export default function App() {
  const controlsRef = useRef<GameControls | null>(null);
  const [score, setScore] = useState(0);
  const [bestScore, updateBestScore] = useHighScore("math-invaders-best-score");
  const updateBestScoreRef = useRef(updateBestScore);
  updateBestScoreRef.current = updateBestScore;
  const [paused, setPaused] = useState(false);
  const [gameActive, setGameActive] = useState(false);

  const handleScore = useCallback((nextScore: number) => {
    setScore(nextScore);
    updateBestScoreRef.current(nextScore);
  }, []);

  return (
    <GameShell
      topbar={
        <GameTopbar
          title="Math Invaders"
          score={score}
          showScore
          stats={[{ label: "Best", value: bestScore }]}
        />
      }
    >
      {/* KAPLAY letterboxes its fixed virtual resolution to fill this box. */}
      <GameCanvas
        controlsRef={controlsRef}
        onScore={handleScore}
        onPauseChange={setPaused}
        onGameActiveChange={setGameActive}
      />
      {gameActive && (
        <div className="absolute right-3 top-3 z-10 flex gap-2" aria-label="Game controls">
        <button
          type="button"
          onClick={() => controlsRef.current?.pause()}
          className="min-h-10 min-w-10 rounded-lg border border-line bg-panel px-3 text-sm font-bold text-ink shadow-sm"
          aria-label={paused ? "Resume game" : "Pause game"}
          aria-pressed={paused}
        >
          {paused ? "Play" : "Pause"}
        </button>
        <button
          type="button"
          onClick={() => controlsRef.current?.restart()}
          className="min-h-10 min-w-10 rounded-lg border border-line bg-panel px-3 text-sm font-bold text-ink shadow-sm"
          aria-label="Restart game"
        >
          Restart
        </button>
        <button
          type="button"
          onClick={() => controlsRef.current?.stop()}
          className="min-h-10 min-w-10 rounded-lg border border-line bg-panel px-3 text-sm font-bold text-danger shadow-sm"
          aria-label="Stop game"
        >
          Stop
        </button>
        </div>
      )}
    </GameShell>
  );
}

interface GameCanvasProps {
  controlsRef: { current: GameControls | null };
  onScore: (score: number) => void;
  onPauseChange: (paused: boolean) => void;
  onGameActiveChange: (active: boolean) => void;
}

function GameCanvas({
  controlsRef,
  onScore,
  onPauseChange,
  onGameActiveChange,
}: GameCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const { playDrop } = useGameSounds();
  const playPopRef = useRef(playDrop);
  playPopRef.current = playDrop;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const controls = startGame(
      canvas,
      onScore,
      onPauseChange,
      onGameActiveChange,
      () => playPopRef.current(),
    );
    controlsRef.current = controls;
    return () => {
      controlsRef.current = null;
      controls.dispose();
    };
  }, [controlsRef, onScore, onPauseChange, onGameActiveChange]);

  return <canvas ref={canvasRef} className="w-full h-full block touch-none" />;
}
