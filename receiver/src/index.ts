// The engine as a package (receiver/node): what an app embedding its own receiver uses.
export { type Arrival, Receiver } from "./receiver.ts";
export type { Pairing } from "./auth.ts";
export { stateDirectory } from "./state-directory.ts";
// 1.4: the network a receiver listens on and the name phones are given (Receiver.setNetwork)
export { type LanChoice, listLanChoices } from "./lan.ts";
export { hostName } from "./validation.ts";
