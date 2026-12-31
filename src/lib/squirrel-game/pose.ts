// T-225: how the squirrel holds its body, as plain numbers. No 3D in here: the
// model turns the joints, this says how much. Angles in radians, lengths in
// squirrels (it is 1 tall).

export type Mood = 'run' | 'jump' | 'fly' | 'hello' | 'happy' | 'dizzy' | 'sad';

const JOINTS = {
  /** Up from the ground, and forwards (+) or backwards (-) with the whole body. */
  lift: 0,
  pitch: 0,
  roll: 0,
  squash: 0,
  headPitch: 0,
  headYaw: 0,
  headRoll: 0,
  /** Arms and legs: + is forwards. `Out` opens the arm to the side, up to over the head. */
  armLeft: 0.25,
  armRight: 0.25,
  armLeftOut: 0.25,
  armRightOut: 0.25,
  elbowLeft: 0.5,
  elbowRight: 0.5,
  legLeft: 0,
  legRight: 0,
  /** The tail: how much it curls, and to which side. */
  curl: 0.3,
  sway: 0,
  /** 1 open, 0 closed. */
  eyes: 1,
};
export type Pose = typeof JOINTS;
const NAMES = Object.keys(JOINTS) as (keyof Pose)[];

/** Radians of the step for each metre run. */
const STRIDE = 0.95;

const { sin, cos, abs, PI } = Math;

/** A blink every few seconds, as long as a real one. */
const blink = (time: number) => (time % 3.4 < 0.13 ? 0.1 : 1);

export function poseFor(mood: Mood, time: number, metres = 0): Pose {
  const breath = sin(time * 2.4);
  const still: Pose = {
    ...JOINTS,
    squash: breath * 0.012,
    sway: sin(time * 1.7) * 0.16,
    eyes: blink(time),
  };

  if (mood === 'run') {
    const step = metres * STRIDE;
    const swing = sin(step);
    return {
      ...JOINTS,
      // Two bounces for each pair of steps, and the head keeps nearly level.
      lift: abs(cos(step)) * 0.07,
      squash: cos(step * 2) * 0.035,
      pitch: 0.22,
      roll: swing * 0.05,
      headPitch: -0.16,
      headRoll: -swing * 0.05,
      armLeft: -swing * 1.05,
      armRight: swing * 1.05,
      armLeftOut: 0.68,
      armRightOut: 0.68,
      elbowLeft: 1.15,
      elbowRight: 1.15,
      legLeft: swing * 1.05,
      legRight: -swing * 1.05,
      // Low and swinging: from behind it must not hide the arms and the shirt.
      curl: 0.1 + cos(step * 2) * 0.05,
      sway: swing * 0.26,
    };
  }
  if (mood === 'jump') {
    return {
      ...JOINTS,
      pitch: 0.12,
      squash: 0.07,
      headPitch: -0.2,
      armLeft: 0.3,
      armRight: 0.3,
      armLeftOut: 1.9,
      armRightOut: 1.9,
      elbowLeft: 0.2,
      elbowRight: 0.2,
      legLeft: 0.95,
      legRight: -0.6,
      curl: 0.02,
      sway: -0.4,
    };
  }
  if (mood === 'fly') {
    // Hanging from the jetpack: it balances with its arms, and its legs swing.
    const swing = sin(time * 3.2);
    return {
      ...JOINTS,
      lift: swing * 0.03,
      pitch: 0.42,
      roll: sin(time * 2.1) * 0.07,
      headPitch: -0.38,
      armLeft: -0.35,
      armRight: -0.35,
      armLeftOut: 1.15 + swing * 0.12,
      armRightOut: 1.15 - swing * 0.12,
      elbowLeft: 0.3,
      elbowRight: 0.3,
      legLeft: -0.35 + swing * 0.3,
      legRight: -0.35 - swing * 0.3,
      // The tail, far from the fire.
      curl: 0.05,
      sway: 0.62 + sin(time * 2.1) * 0.1,
    };
  }
  if (mood === 'hello') {
    return {
      ...still,
      headRoll: 0.1 + sin(time * 1.3) * 0.05,
      headYaw: sin(time * 0.9) * 0.12,
      // One hand up, waving from the elbow.
      armRight: 0.1,
      armRightOut: 1.8 + sin(time * 7) * 0.08,
      elbowRight: 0.55 + sin(time * 7) * 0.4,
      // The tail to the other side, where it can be seen.
      sway: -0.42 + sin(time * 1.7) * 0.12,
    };
  }
  if (mood === 'happy') {
    const hop = abs(sin(time * 5));
    return {
      ...still,
      lift: hop * 0.14,
      squash: (hop - 0.5) * 0.08,
      headPitch: -0.12,
      headRoll: sin(time * 5) * 0.08,
      armLeft: 0.2,
      armRight: 0.2,
      armLeftOut: 2.45 + sin(time * 10) * 0.18,
      armRightOut: 2.45 - sin(time * 10) * 0.18,
      elbowLeft: 0.2,
      elbowRight: 0.2,
      sway: sin(time * 5) * 0.3,
    };
  }
  // Sitting on the ground after the crash: `dizzy` still going round, `sad` when it is over.
  const isDizzy = mood === 'dizzy';
  return {
    ...still,
    lift: -0.15,
    pitch: isDizzy ? -0.22 : -0.06,
    headPitch: isDizzy ? sin(time * 6) * 0.16 : 0.26 + breath * 0.02,
    headRoll: isDizzy ? cos(time * 6) * 0.2 : 0.08,
    armLeft: isDizzy ? -0.4 : 0.5,
    armRight: isDizzy ? -0.4 : 0.5,
    armLeftOut: isDizzy ? 0.8 : 0.15,
    armRightOut: isDizzy ? 0.8 : 0.15,
    legLeft: PI / 2 - 0.1,
    legRight: PI / 2 - 0.1,
    curl: 0.42,
    eyes: isDizzy ? 0.35 : 0.7 * blink(time),
  };
}

/** The arms, for what is in its hands: the magnet up, the coffee at its side. From 0 to 1. */
export const carrying = (
  pose: Pose,
  { magnet, coffee }: { magnet: number; coffee: number }
): Pose => ({
  ...pose,
  armLeft: pose.armLeft + (0.1 - pose.armLeft) * magnet,
  armLeftOut: pose.armLeftOut + (2.05 - pose.armLeftOut) * magnet,
  elbowLeft: pose.elbowLeft + (0.05 - pose.elbowLeft) * magnet,
  // It takes care not to spill it: this arm hardly swings.
  armRight: pose.armRight + (pose.armRight * 0.15 - pose.armRight) * coffee,
  armRightOut: pose.armRightOut + (1.55 - pose.armRightOut) * coffee,
  elbowRight: pose.elbowRight + (1.1 - pose.elbowRight) * coffee,
  // And the tail goes to the other side.
  sway: pose.sway * (1 - 2 * coffee),
});

/** From one pose towards another, so that nothing jumps when the mood changes. */
export const towards = (from: Pose, to: Pose, amount: number): Pose =>
  Object.fromEntries(
    NAMES.map(name => [name, from[name] + (to[name] - from[name]) * amount])
  ) as Pose;
