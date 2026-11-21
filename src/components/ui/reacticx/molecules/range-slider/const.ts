import type { WithSpringConfig } from "react-native-reanimated";

const SPRING_GLIDE: WithSpringConfig = {
  stiffness: 700,
  damping: 50,
  mass: 0.5,
};

const SPRING_BOUNCY: WithSpringConfig = {
  stiffness: 500,
  damping: 14,
  mass: 0.7,
};

const TRACK_HEIGHT = 36;
const THUMB_WIDTH = 8;
const THUMB_HEIGHT = 22;
const TICK_SIZE = 4;
const TICK_INSET = 18;
const ACTIVE_SCALE_Y = 1.35;

// The registry ships a dark-only palette of translucent whites; this project hands
// the colours in from the tokens at every call site, so these are only a fallback.
const THEME = {
  track: "rgba(120,120,128,0.22)",
  fill: "rgba(120,120,128,0.32)",
  thumb: "#ffffff",
  tick: "rgba(120,120,128,0.45)",
};

export {
  SPRING_GLIDE,
  SPRING_BOUNCY,
  TRACK_HEIGHT,
  THUMB_WIDTH,
  THUMB_HEIGHT,
  TICK_SIZE,
  TICK_INSET,
  ACTIVE_SCALE_Y,
  THEME,
};
