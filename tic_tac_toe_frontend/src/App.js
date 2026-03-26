import React, { useEffect, useMemo, useRef, useState } from "react";

/**
 * Winning line indices for a 3x3 Tic Tac Toe board.
 * Each entry is a triple of cell indices in a 1D 0..8 array.
 */
const WIN_LINES = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8], // rows
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8], // cols
  [0, 4, 8],
  [2, 4, 6], // diagonals
];

function computeWinner(board) {
  for (const line of WIN_LINES) {
    const [a, b, c] = line;
    if (board[a] && board[a] === board[b] && board[a] === board[c]) {
      return { winner: board[a], line };
    }
  }
  return { winner: null, line: null };
}

function isDraw(board, winner) {
  return !winner && board.every((c) => c !== null);
}

/**
 * Simple WebAudio-based click tones (no external files).
 * We keep this intentionally subtle and modern.
 */
function useSound() {
  const audioCtxRef = useRef(null);

  const getAudioCtx = () => {
    if (!audioCtxRef.current) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return null;
      audioCtxRef.current = new Ctx();
    }
    return audioCtxRef.current;
  };

  const playTone = (frequency, durationMs, type = "sine", gain = 0.035) => {
    const ctx = getAudioCtx();
    if (!ctx) return;

    // If user hasn't interacted yet, resume may be required in some browsers.
    if (ctx.state === "suspended") {
      ctx.resume().catch(() => {
        // Ignore; some environments disallow programmatic resume.
      });
    }

    const osc = ctx.createOscillator();
    const g = ctx.createGain();

    osc.type = type;
    osc.frequency.value = frequency;

    // Quick attack / release envelope to avoid clicks.
    const now = ctx.currentTime;
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(gain, now + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, now + durationMs / 1000);

    osc.connect(g);
    g.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + durationMs / 1000 + 0.02);
  };

  const api = useMemo(() => {
    return {
      click() {
        playTone(420, 90, "triangle", 0.03);
      },
      win() {
        // Two-tone arpeggio
        playTone(523.25, 120, "sine", 0.035); // C5
        setTimeout(() => playTone(659.25, 160, "sine", 0.04), 110); // E5
      },
      draw() {
        playTone(220, 140, "sine", 0.03);
        setTimeout(() => playTone(196, 140, "sine", 0.03), 130);
      },
      reset() {
        playTone(330, 80, "triangle", 0.02);
      },
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return api;
}

function Square({ value, onClick, isWinning, isDisabled }) {
  const ariaLabel = value ? `Square ${value}` : "Empty square";

  return (
    <button
      type="button"
      className={[
        "ttt-square",
        isWinning ? "ttt-square--winning" : "",
        isDisabled ? "ttt-square--disabled" : "",
        value === "X" ? "ttt-square--x" : "",
        value === "O" ? "ttt-square--o" : "",
      ]
        .filter(Boolean)
        .join(" ")}
      onClick={onClick}
      disabled={isDisabled}
      aria-label={ariaLabel}
    >
      <span className="ttt-mark" aria-hidden="true">
        {value}
      </span>
    </button>
  );
}

// PUBLIC_INTERFACE
export default function App() {
  /**
   * PUBLIC_INTERFACE
   * Tic Tac Toe single-page app.
   *
   * - Local 2-player (X/O) turn-based play.
   * - Win/draw detection.
   * - Winning line highlight.
   * - Reset/new game controls and optional sound effects.
   *
   * Environment variables supported (optional):
   * - REACT_APP_NODE_ENV: affects minor debug labeling only.
   */
  const [board, setBoard] = useState(Array(9).fill(null));
  const [xIsNext, setXIsNext] = useState(true);
  const [soundEnabled, setSoundEnabled] = useState(true);

  const { winner, line } = useMemo(() => computeWinner(board), [board]);
  const draw = useMemo(() => isDraw(board, winner), [board, winner]);

  const sound = useSound();

  const status = useMemo(() => {
    if (winner) return `Winner: ${winner}`;
    if (draw) return "Draw";
    return `Next player: ${xIsNext ? "X" : "O"}`;
  }, [winner, draw, xIsNext]);

  const statusToneRef = useRef({ lastWinner: null, lastDraw: false });

  useEffect(() => {
    // Play result sounds only on state transitions into win/draw.
    if (!soundEnabled) return;

    const prev = statusToneRef.current;

    if (winner && prev.lastWinner !== winner) {
      sound.win();
    } else if (draw && prev.lastDraw !== true) {
      sound.draw();
    }

    statusToneRef.current = { lastWinner: winner, lastDraw: draw };
  }, [winner, draw, sound, soundEnabled]);

  const handleSquareClick = (idx) => {
    if (winner || board[idx]) return;

    setBoard((prev) => {
      const next = prev.slice();
      next[idx] = xIsNext ? "X" : "O";
      return next;
    });
    setXIsNext((v) => !v);

    if (soundEnabled) sound.click();
  };

  const resetGame = () => {
    setBoard(Array(9).fill(null));
    setXIsNext(true);
    statusToneRef.current = { lastWinner: null, lastDraw: false };
    if (soundEnabled) sound.reset();
  };

  const newGame = () => {
    // For this app, "New game" is equivalent to reset but kept as a separate control
    // as requested by the work item.
    resetGame();
  };

  const winningSet = useMemo(() => {
    if (!line) return new Set();
    return new Set(line);
  }, [line]);

  const gameOver = Boolean(winner) || draw;

  return (
    <div className="ttt-page">
      <main className="ttt-shell" role="main">
        <header className="ttt-header">
          <h1 className="ttt-title">Tic Tac Toe</h1>
          <p
            className={[
              "ttt-status",
              winner ? "ttt-status--win" : "",
              draw ? "ttt-status--draw" : "",
            ]
              .filter(Boolean)
              .join(" ")}
            role="status"
            aria-live="polite"
          >
            {status}
          </p>
        </header>

        <section
          className="ttt-boardCard"
          aria-label="Tic Tac Toe board"
          role="region"
        >
          <div className="ttt-board" role="grid" aria-label="3 by 3 game grid">
            {board.map((value, idx) => (
              <Square
                key={idx}
                value={value}
                onClick={() => handleSquareClick(idx)}
                isWinning={winningSet.has(idx)}
                isDisabled={Boolean(value) || gameOver}
              />
            ))}
          </div>
        </section>

        <section className="ttt-controls" aria-label="Game controls">
          <div className="ttt-buttonsRow">
            <button
              type="button"
              className="ttt-button ttt-button--primary"
              onClick={resetGame}
            >
              Reset
            </button>
            <button
              type="button"
              className="ttt-button ttt-button--secondary"
              onClick={newGame}
            >
              New game
            </button>
          </div>

          <div className="ttt-toggleRow">
            <label className="ttt-toggle">
              <input
                type="checkbox"
                checked={soundEnabled}
                onChange={(e) => setSoundEnabled(e.target.checked)}
              />
              <span className="ttt-toggleUi" aria-hidden="true" />
              <span className="ttt-toggleText">Sound</span>
            </label>

            <div className="ttt-hint" aria-label="Hint">
              {gameOver ? "Start again using Reset or New game." : "Tap a square to play."}
            </div>
          </div>
        </section>

        <footer className="ttt-footer">
          <small className="ttt-footerText">
            Local 2‑player • Minimal UI • Responsive layout
          </small>
        </footer>
      </main>
    </div>
  );
}
