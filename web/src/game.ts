import kaplay from "kaplay";

// Solve each math balloon by choosing its answer before it reaches the ground.
const VW = 400;
const VH = 600;
const BALL_RADIUS = 38;
const BALL_GROUND_Y = VH - 165;
const MAX_LIVES = 3;
const MAX_LEVEL = 5;
const LEVEL_NAMES = [
  "Addition",
  "Subtraction",
  "Division",
  "Multiplication",
  "Hard Division",
] as const;

export interface GameControls {
  dispose: () => void;
  pause: () => void;
  restart: () => void;
  stop: () => void;
}

export function startGame(
  canvas: HTMLCanvasElement,
  onScore: (n: number) => void,
  onPauseChange: (paused: boolean) => void = () => {},
  onGameActiveChange: (active: boolean) => void = () => {},
  onBalloonPop: () => void = () => {},
): GameControls {
  const k = kaplay({
    canvas,
    width: VW,
    height: VH,
    letterbox: true,
    background: [24, 24, 27],
    global: false,
    pixelDensity: Math.min(window.devicePixelRatio || 1, 2),
  });
  let handleCanvasAnswer: (event: PointerEvent) => void = () => {};
  let togglePauseHandler: (() => void) | null = null;
  let restartHandler: (() => void) | null = null;
  let stopHandler: (() => void) | null = null;
  const handleCanvasPointerDown = (event: PointerEvent): void => {
    handleCanvasAnswer(event);
  };
  canvas.addEventListener("pointerdown", handleCanvasPointerDown);

  k.scene("menu", () => {
    onPauseChange(false);
    onGameActiveChange(false);
    onScore(0);
    handleCanvasAnswer = () => {};
    togglePauseHandler = null;
    restartHandler = () => k.go("play");
    stopHandler = () => k.go("menu");

    k.add([
      k.text("🎈 Math Balloon Pop", { size: 32 }),
      k.anchor("center"),
      k.pos(VW / 2, 180),
      k.color(255, 255, 255),
    ]);

    k.add([
    k.text("Choose a level", { size: 20 }),
      k.anchor("center"),
    k.pos(VW / 2, 145),
    k.color(190, 195, 210),
    ]);

    LEVEL_NAMES.forEach((name, index) => {
    const level = index + 1;
    const column = index === 4 ? 1 : index % 2;
    const row = index === 4 ? 2 : Math.floor(index / 2);
    const x = index === 4 ? VW / 2 : (column === 0 ? 105 : VW - 105);
    const y = 235 + row * 100;
    const button = k.add([
      k.rect(170, 72, { radius: 12 }),
      k.color(index % 2 === 0 ? 34 : 59, index % 2 === 0 ? 197 : 130, index % 2 === 0 ? 94 : 246),
      k.area(),
      k.anchor("center"),
      k.pos(x, y),
    ]);
    k.add([
      k.text(`LEVEL ${level}\n${name}`, { size: 18, align: "center" }),
      k.anchor("center"),
      k.pos(x, y),
      k.color(255, 255, 255),
    ]);

    button.onClick(() => k.go("play", level));
    });

    k.onKeyPress("enter", () => k.go("play", 1));
    k.onKeyPress("space", () => k.go("play", 1));
  });

  k.scene("play", (startLevel: number = 1) => {
    onGameActiveChange(true);
    let score = 0;
    let lives = MAX_LIVES;
    let nextProblemId = 0;
    const selectedStartLevel = Math.max(1, Math.min(MAX_LEVEL, Math.floor(startLevel)));
    let currentLevel = selectedStartLevel;
    let selectedProblemId: number | null = null;
    let selectedChoiceIndex = 0;
    let isGameOver = false;
    let paused = false;
    onPauseChange(false);
    togglePauseHandler = () => togglePause();
    restartHandler = () => k.go("play", selectedStartLevel);
    stopHandler = () => k.go("menu");
    const activeProblems = new Map<number, {
      answer: number;
      text: string;
      hint: string;
      choices: number[];
      pop: () => void;
    }>();
    const choiceObjects: { destroy: () => void }[] = [];
    onScore(0);

    const scoreLabel = k.add([
      k.text("Score: 0", { size: 18 }),
      k.color(255, 255, 255),
      k.pos(16, 16),
    ]);
    const levelLabel = k.add([
      k.text("Level 1/5 - Addition", { size: 16 }),
      k.color(96, 165, 250),
      k.anchor("center"),
      k.pos(VW / 2, 22),
    ]);
    const heartsLabel = k.add([
      k.text("♥ ♥ ♥", { size: 24 }),
      k.color(248, 72, 99),
      k.anchor("topright"),
      k.pos(VW - 16, 60),
    ]);
    const hintLabel = k.add([
      k.text("Get ready...", { size: 14 }),
      k.color(250, 204, 21),
      k.anchor("center"),
      k.pos(VW / 2, VH - 116),
    ]);
    const feedbackLabel = k.add([
      k.text("Tap a balloon, then tap an answer", { size: 14 }),
      k.color(190, 195, 210),
      k.anchor("center"),
      k.pos(VW / 2, VH - 87),
    ]);
    const pauseLabel = k.add([
      k.text("PAUSED", { size: 32 }),
      k.color(255, 255, 255),
      k.anchor("center"),
      k.pos(VW / 2, VH / 2),
    ]);
    pauseLabel.hidden = true;
    k.add([
      k.rect(VW, 4),
      k.color(248, 72, 99),
      k.pos(0, BALL_GROUND_Y),
    ]);

    const ballColors = [
      k.rgb(239, 68, 68),
      k.rgb(59, 130, 246),
      k.rgb(34, 197, 94),
      k.rgb(250, 204, 21),
    ];

    function updateLevel(): void {
      currentLevel = selectedStartLevel;
      levelLabel.text = `Level ${currentLevel}/${MAX_LEVEL} - ${LEVEL_NAMES[currentLevel - 1]}`;
    }

    function endGame(): void {
      if (isGameOver) return;
      isGameOver = true;
      clearChoices();
      handleCanvasAnswer = () => {};
      k.wait(0.65, () => k.go("over", score, selectedStartLevel));
    }

    function loseLife(message: string): void {
      if (isGameOver) return;
      lives -= 1;
      heartsLabel.text = `${"♥ ".repeat(Math.max(0, lives))}${"♡ ".repeat(MAX_LIVES - Math.max(0, lives))}`.trim();
      feedbackLabel.text = message;
      feedbackLabel.color = k.rgb(248, 72, 99);
      if (lives <= 0) endGame();
    }

    function makeProblem(level: number): { text: string; answer: number; hint: string } {
      switch (level) {
        // LEVEL 1 - ADDITION
        case 1: {
          const a = Math.floor(k.rand(1, 11));
          const b = Math.floor(k.rand(1, 11));
          return {
            text: `${a} + ${b}`,
            answer: a + b,
            hint: `Hint: add ${a} and ${b}`,
          };
        }

        // LEVEL 2 - SUBTRACTION
        case 2: {
          const a = Math.floor(k.rand(5, 21));
          const b = Math.floor(k.rand(1, a + 1));
          return {
            text: `${a} - ${b}`,
            answer: a - b,
            hint: `Hint: subtract ${b} from ${a}`,
          };
        }

        // LEVEL 3 - DIVISION
        case 3: {
          const answer = Math.floor(k.rand(1, 11));
          const divisor = Math.floor(k.rand(1, 11));
          const dividend = answer * divisor;
          return {
            text: `${dividend} ÷ ${divisor}`,
            answer,
            hint: `Hint: ${dividend} divided by ${divisor}`,
          };
        }

        // LEVEL 4 - MULTIPLICATION
        case 4: {
          const a = Math.floor(k.rand(1, 13));
          const b = Math.floor(k.rand(1, 13));
          return {
            text: `${a} × ${b}`,
            answer: a * b,
            hint: `Hint: multiply ${a} by ${b}`,
          };
        }

        // LEVEL 5 - HARD DIVISION
        default: {
          const answer = Math.floor(k.rand(2, 16));
          const divisor = Math.floor(k.rand(2, 13));
          const dividend = answer * divisor;
          return {
            text: `${dividend} ÷ ${divisor}`,
            answer,
            hint: `Hint: ${dividend} divided by ${divisor}`,
          };
        }
      }
    }

    function makeChoices(answer: number, level: number): number[] {
      const choices = new Set([answer]);
      const spread = Math.min(5, 2 + level);
      while (choices.size < 3) {
        const offset = Math.floor(k.rand(1, spread + 1));
        const candidate = Math.max(0, answer + (k.rand(0,1) < 0.5 ? -offset : offset));
        choices.add(candidate);
      }
      return k.shuffle(Array.from(choices));
    }

    function clearChoices(): void {
      for (const object of choiceObjects) object.destroy();
      choiceObjects.length = 0;
    }

    function updateTargetLabel(): void {
      const ids = Array.from(activeProblems.keys());
      if (selectedProblemId === null || ids.length === 0) {
        hintLabel.text = "Waiting for the next balloon...";
        return;
      }
      const index = ids.indexOf(selectedProblemId);
      const problem = activeProblems.get(selectedProblemId);
      if (problem) hintLabel.text = `Target ${index + 1}/${ids.length}: ${problem.text} = ?\n${problem.hint}`;
    }

    function showChoices(): void {
      clearChoices();
      updateTargetLabel();
      if (selectedProblemId === null) return;
      const problem = activeProblems.get(selectedProblemId);
      if (!problem) return;

      const choiceRadius = 30;
      const gap = 30;
      const totalWidth = choiceRadius * 2 * problem.choices.length + gap * (problem.choices.length - 1);
      const startX = (VW - totalWidth) / 2 + choiceRadius;

      problem.choices.forEach((choice, index) => {
        const x = startX + index * (choiceRadius * 2 + gap);
        const button = k.add([
          k.circle(choiceRadius),
          k.color(k.rgb(59, 130, 246)),
          k.anchor("center"),
          k.pos(x, VH - 42),
          k.outline(index === selectedChoiceIndex ? 4 : 1, k.rgb(255, 255, 255)),
        ]);
        const label = k.add([
          k.text(String(choice), { size: 22 }),
          k.color(255, 255, 255),
          k.anchor("center"),
          k.pos(x, VH - 42),
        ]);
        choiceObjects.push(button, label);
      });
    }

    function removeProblem(id: number): void {
      const problem = activeProblems.get(id);
      if (!problem) return;
      problem.pop();

      const removedSelection = selectedProblemId === id;
      if (removedSelection) {
        selectedProblemId = activeProblems.keys().next().value ?? null;
        selectedChoiceIndex = 0;
      }

      if (isGameOver) {
        clearChoices();
      } else if (removedSelection) {
        showChoices();
      } else {
        updateTargetLabel();
      }
    }

    function togglePause(): void {
      if (isGameOver) return;
      paused = !paused;
      onPauseChange(paused);
      pauseLabel.hidden = !paused;
      feedbackLabel.text = paused ? "PAUSED - Press P to Resume" : "Game Resumed";
      feedbackLabel.color = k.rgb(250, 204, 21);
    }

    function resolveProblem(id: number, choice: number): void {
      const problem = activeProblems.get(id);
      if (!problem || paused || isGameOver || selectedProblemId !== id) return;
      onBalloonPop();

      if (choice === problem.answer) {
        score += 1;
        updateLevel();
        scoreLabel.text = `Score: ${score}`;
        onScore(score);
        feedbackLabel.text = "POP! Great job!";
        feedbackLabel.color = k.rgb(34, 197, 94);
      } else {
        loseLife("Wrong answer — the balloon popped!");
      }

      removeProblem(id);
      if (isGameOver) return;
    }

    function answerAtChoice(index: number): void {
      if (paused || selectedProblemId === null) return;
      const problem = activeProblems.get(selectedProblemId);
      const choice = problem?.choices[index];
      if (choice === undefined) return;
      selectedChoiceIndex = index;
      resolveProblem(selectedProblemId, choice);
    }

    handleCanvasAnswer = (event: PointerEvent) => {
      if (paused || isGameOver || selectedProblemId === null) return;
      const problem = activeProblems.get(selectedProblemId);
      if (!problem) return;

      const rect = canvas.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;
      const scale = Math.min(rect.width / VW, rect.height / VH);
      const offsetX = (rect.width - VW * scale) / 2;
      const offsetY = (rect.height - VH * scale) / 2;
      const x = (event.clientX - rect.left - offsetX) / scale;
      const y = (event.clientY - rect.top - offsetY) / scale;
      const choiceY = VH - 42;
      if (Math.abs(y - choiceY) > 42) return;

      const choiceRadius = 30;
      const gap = 30;
      const totalWidth = choiceRadius * 2 * problem.choices.length + gap * (problem.choices.length - 1);
      const startX = (VW - totalWidth) / 2 + choiceRadius;
      for (let index = 0; index < problem.choices.length; index += 1) {
        const choiceX = startX + index * (choiceRadius * 2 + gap);
        if (Math.hypot(x - choiceX, y - choiceY) <= choiceRadius + 12) {
          event.preventDefault();
          answerAtChoice(index);
          return;
        }
      }
    };

    function selectBalloon(direction: number): void {
      if (paused) return;
      const ids = Array.from(activeProblems.keys());
      if (ids.length === 0) return;
      const currentIndex = selectedProblemId === null ? -1 : ids.indexOf(selectedProblemId);
      const nextIndex = currentIndex < 0 ? 0 : (currentIndex + direction + ids.length) % ids.length;
      selectedProblemId = ids[nextIndex] ?? null;
      selectedChoiceIndex = 0;
      showChoices();
    }

    function spawnBall(): void {
      if (isGameOver) return;
      updateLevel();
      const problem = makeProblem(currentLevel);
      const id = nextProblemId++;
      const equationSize = problem.text.length >= 8 ? 14 : problem.text.length >= 7 ? 16 : 20;
      const ball = k.add([
        k.circle(BALL_RADIUS),
        k.color(k.choose(ballColors)),
        k.area(),
        k.anchor("center"),
        k.pos(k.rand(BALL_RADIUS, VW - BALL_RADIUS), -BALL_RADIUS),
        k.scale(1),
        k.outline(2, k.rgb(255, 255, 255)),
      ]);
      const equation = k.add([
        k.text(problem.text, { size: equationSize }),
        k.color(255, 255, 255),
        k.area(),
        k.anchor("center"),
        k.scale(1),
        k.pos(ball.pos.x, ball.pos.y),
      ]);

      activeProblems.set(id, {
        answer: problem.answer,
        text: problem.text,
        hint: problem.hint,
        choices: makeChoices(problem.answer, currentLevel),
        pop: () => {
          if (!activeProblems.has(id)) return;
          activeProblems.delete(id);
          let scale = 1;
          const shrink = ball.onUpdate(() => {
            scale -= k.dt() * 5;
            ball.scale = k.vec2(Math.max(0, scale));
            equation.scale = k.vec2(Math.max(0, scale));
            equation.pos = ball.pos;
            if (scale <= 0.05) {
              shrink.cancel();
              k.destroy(ball);
              k.destroy(equation);
            }
          });
        },
      });

      feedbackLabel.text = "Tap an answer to pop the balloon!";
      feedbackLabel.color = k.rgb(190, 195, 210);
      if (selectedProblemId === null) {
        selectedProblemId = id;
        selectedChoiceIndex = 0;
        showChoices();
      } else {
        updateTargetLabel();
      }

      const selectThisBalloon = () => {
        if (paused || isGameOver || !activeProblems.has(id)) return;
        selectedProblemId = id;
        selectedChoiceIndex = 0;
        showChoices();
      };
      ball.onClick(selectThisBalloon);
      equation.onClick(selectThisBalloon);

      ball.onUpdate(() => {
        if (paused) return;

        if (isGameOver || !activeProblems.has(id)) return;
        const fallSpeed = 48 + (currentLevel - 1) * 16;
        ball.pos.y += fallSpeed * k.dt();
        equation.pos = ball.pos;
        if (ball.pos.y + BALL_RADIUS >= BALL_GROUND_Y) {
          if (!activeProblems.has(id)) return;
          removeProblem(id);
          feedbackLabel.text = "A balloon reached the ground — no life lost.";
          feedbackLabel.color = k.rgb(190, 195, 210);
        }
      });
    }

    function scheduleNextBall(): void {
      const delay = Math.max(1.6, 3.4 - (currentLevel - 1) * 0.35);

      k.wait(delay, () => {
        if (paused) {
          scheduleNextBall();
          return;
        }
        if (isGameOver) return;
        spawnBall();
        scheduleNextBall();
      });
    }

    k.onKeyPress("up", () => selectBalloon(-1));
    k.onKeyPress("left", () => answerAtChoice(0));
    k.onKeyPress("down", () => answerAtChoice(1));
    k.onKeyPress("right", () => answerAtChoice(2));
    k.onKeyPress("p", togglePause);

    spawnBall();
    scheduleNextBall();
  });

  k.scene("over", (finalScore: number, startLevel: number = 1) => {
    onPauseChange(false);
    onGameActiveChange(false);
    handleCanvasAnswer = () => {};
    togglePauseHandler = null;
    restartHandler = () => k.go("play", startLevel);
    stopHandler = () => k.go("menu");
    k.add([k.text("Game Over", { size: 40 }), k.anchor("center"), k.pos(VW / 2, VH / 2 - 30), k.color(255, 255, 255)]);
    k.add([k.text(`Score: ${finalScore}`, { size: 24 }), k.anchor("center"), k.pos(VW / 2, VH / 2 + 16), k.color(16, 185, 129)]);
    k.add([k.text("tap or press Enter to play again", { size: 16 }), k.anchor("center"), k.pos(VW / 2, VH / 2 + 56), k.color(160, 160, 160)]);
    k.onMousePress(() => k.go("play", startLevel));
    k.onKeyPress("enter", () => k.go("play", startLevel));
    k.onKeyPress("space", () => k.go("play", startLevel));
  });

  k.go("menu");
  return {
    dispose: () => {
      handleCanvasAnswer = () => {};
      canvas.removeEventListener("pointerdown", handleCanvasPointerDown);
      k.quit();
    },
    pause: () => togglePauseHandler?.(),
    restart: () => {
      onPauseChange(false);
      restartHandler?.();
    },
    stop: () => {
      onPauseChange(false);
      stopHandler?.();
    },
  };
}