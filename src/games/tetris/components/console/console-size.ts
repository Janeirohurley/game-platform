import { isDesk } from "@/components/game-frame/use-desk";

/** Dimensions de conception de la console (cf. `tetris-console.module.css`). */
const DESIGN_WIDTH = 640;
const DESIGN_HEIGHT = 960;
/** Ce qu'il faut garder de chaque côté pour le nom et les touches. */
const SIDES = 470;

/** En ordinateur : l'échelle de la console entière. */
export const consoleScale = (width: number, height: number) =>
  Math.min(1.15, width / DESIGN_WIDTH, height / DESIGN_HEIGHT);

/**
 * Au téléphone : la plus grande case qui tient, en pixels entiers pour que la
 * grille reste nette. `width` et `height` sont la place de l'écran vert, avec
 * son cadre, sans les boutons.
 */
export function cellSize(width: number, height: number) {
  const side = width < 360 ? 66 : 82;
  const cell = Math.floor(Math.min((width - side - 42) / 10, (height - 28) / 20));
  return { cell: Math.max(8, Math.min(34, cell)), side };
}

/** Garde la console à la taille de l'écran, sans repasser par React. */
export function fitConsole(app: HTMLDivElement | null) {
  const main = app?.closest("main");
  const screen = app?.querySelector<HTMLElement>("[data-ecran]");
  if (!app || !main || !screen) return;

  const fit = () => {
    const { clientWidth: width, clientHeight: height } = main;
    if (isDesk()) {
      main.style.setProperty("--e", consoleScale(width - SIDES, height - 28).toFixed(4));
      ["--c", "--g", "--b", "--cote"].forEach((name) => app.style.removeProperty(name));
      return;
    }
    const lying = width > height && height <= 520;
    const { cell, side } = cellSize(
      lying ? width : screen.clientWidth,
      screen.clientHeight - (lying ? 0 : 24),
    );
    const line = cell >= 18 ? "2px" : "1px";
    app.style.setProperty("--c", `${cell}px`);
    app.style.setProperty("--cote", `${side}px`);
    app.style.setProperty("--g", line);
    app.style.setProperty("--b", line);
  };

  const observer = new ResizeObserver(fit);
  observer.observe(main);
  observer.observe(screen);
  return () => observer.disconnect();
}
