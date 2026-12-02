/** The three attribute roles the discovery pipeline assigns. */
export type Role = "ORGANIZING" | "COMPARING" | "CONFIRMING";

/** One candidate attribute for a presentation, as the QA dashboard shows it. */
export interface QaAttribute {
  name: string;
  role: Role;
  /** Model confidence in [0, 1]. */
  confidence: number;
  /** How many of the 5 repeated runs kept this attribute. */
  runsAgreeing: number;
}

/** One new presentation run through attribute discovery several times. */
export interface QaPresentation {
  name: string;
  nearestNeighbor: string;
  /** How many attributes the nearest neighbor already has. */
  neighborAttributeCount: number;
  /** Attributes kept in each of the 5 repeated runs. */
  runCounts: number[];
  attributes: QaAttribute[];
}

/**
 * Synthetic QA data: invented families, presentations and attributes, ported verbatim from the
 * author's sanitized standalone page. The layout and role scheme mirror the real dashboards; the
 * values do not come from any real catalog.
 */
export const QA_FAMILIES: { name: string; presentations: QaPresentation[] }[] = [
  {
    name: "Cordless Rotary Tools",
    presentations: [
      {
        name: "Cordless Die Grinders",
        nearestNeighbor: "Corded Die Grinders",
        neighborAttributeCount: 14,
        runCounts: [4, 3, 4, 4, 3],
        attributes: [
          { name: "Battery Voltage", role: "ORGANIZING", confidence: 0.94, runsAgreeing: 5 },
          { name: "Collet Size", role: "COMPARING", confidence: 0.89, runsAgreeing: 5 },
          { name: "No-Load Speed", role: "COMPARING", confidence: 0.82, runsAgreeing: 4 },
          { name: "Charger Included", role: "CONFIRMING", confidence: 0.71, runsAgreeing: 3 },
          { name: "Housing Material", role: "CONFIRMING", confidence: 0.52, runsAgreeing: 1 },
        ],
      },
      {
        name: "Cordless Angle Grinders",
        nearestNeighbor: "Corded Angle Grinders",
        neighborAttributeCount: 16,
        runCounts: [5, 4, 4, 4, 5],
        attributes: [
          { name: "Battery Voltage", role: "ORGANIZING", confidence: 0.95, runsAgreeing: 5 },
          { name: "Disc Diameter", role: "ORGANIZING", confidence: 0.9, runsAgreeing: 5 },
          { name: "Brake Type", role: "COMPARING", confidence: 0.78, runsAgreeing: 4 },
          { name: "Spindle Thread", role: "COMPARING", confidence: 0.74, runsAgreeing: 3 },
          { name: "Cord Length", role: "CONFIRMING", confidence: 0.41, runsAgreeing: 1 },
        ],
      },
      {
        name: "Cordless Impact Wrenches",
        nearestNeighbor: "Pneumatic Impact Wrenches",
        neighborAttributeCount: 12,
        runCounts: [3, 3, 3, 4, 3],
        attributes: [
          { name: "Battery Voltage", role: "ORGANIZING", confidence: 0.93, runsAgreeing: 5 },
          { name: "Drive Size", role: "ORGANIZING", confidence: 0.91, runsAgreeing: 5 },
          { name: "Max Torque", role: "COMPARING", confidence: 0.86, runsAgreeing: 5 },
          { name: "Speed Settings", role: "COMPARING", confidence: 0.67, runsAgreeing: 2 },
          { name: "Grip Type", role: "CONFIRMING", confidence: 0.6, runsAgreeing: 2 },
        ],
      },
    ],
  },
  {
    name: "Pneumatic Fastening",
    presentations: [
      {
        name: "Coil Roofing Nailers",
        nearestNeighbor: "Framing Nailers",
        neighborAttributeCount: 11,
        runCounts: [3, 3, 2, 3, 3],
        attributes: [
          { name: "Nail Length Range", role: "ORGANIZING", confidence: 0.92, runsAgreeing: 5 },
          { name: "Magazine Capacity", role: "COMPARING", confidence: 0.85, runsAgreeing: 5 },
          { name: "Operating Pressure", role: "COMPARING", confidence: 0.8, runsAgreeing: 4 },
          { name: "Depth Adjustment", role: "COMPARING", confidence: 0.66, runsAgreeing: 3 },
          { name: "Trigger Mode", role: "CONFIRMING", confidence: 0.7, runsAgreeing: 3 },
          { name: "Air Fitting", role: "CONFIRMING", confidence: 0.48, runsAgreeing: 1 },
        ],
      },
      {
        name: "Hog Ring Pliers",
        nearestNeighbor: "Crimping Pliers",
        neighborAttributeCount: 9,
        runCounts: [2, 3, 2, 2, 3],
        attributes: [
          { name: "Jaw Reach", role: "ORGANIZING", confidence: 0.9, runsAgreeing: 5 },
          { name: "Ring Capacity", role: "COMPARING", confidence: 0.87, runsAgreeing: 5 },
          { name: "Air-Powered Operation", role: "COMPARING", confidence: 0.76, runsAgreeing: 4 },
          { name: "Handle Coating", role: "CONFIRMING", confidence: 0.55, runsAgreeing: 1 },
        ],
      },
      {
        name: "Brad Nailers",
        nearestNeighbor: "Finish Nailers",
        neighborAttributeCount: 13,
        runCounts: [3, 4, 3, 3, 3],
        attributes: [
          { name: "Nail Gauge", role: "ORGANIZING", confidence: 0.93, runsAgreeing: 5 },
          { name: "Magazine Capacity", role: "COMPARING", confidence: 0.84, runsAgreeing: 4 },
          { name: "Weight", role: "CONFIRMING", confidence: 0.69, runsAgreeing: 3 },
          { name: "Exhaust Direction", role: "CONFIRMING", confidence: 0.62, runsAgreeing: 2 },
        ],
      },
    ],
  },
  {
    name: "Storage Cabinets",
    presentations: [
      {
        name: "Locking File Cabinets",
        nearestNeighbor: "Open File Shelves",
        neighborAttributeCount: 10,
        runCounts: [3, 2, 3, 3, 3],
        attributes: [
          { name: "Drawer Count", role: "ORGANIZING", confidence: 0.94, runsAgreeing: 5 },
          { name: "Lock Type", role: "ORGANIZING", confidence: 0.88, runsAgreeing: 5 },
          { name: "Paper Size", role: "COMPARING", confidence: 0.83, runsAgreeing: 5 },
          { name: "Drawer Rating", role: "COMPARING", confidence: 0.72, runsAgreeing: 3 },
          { name: "Finish", role: "CONFIRMING", confidence: 0.68, runsAgreeing: 3 },
        ],
      },
      {
        name: "Drop Boxes",
        nearestNeighbor: "Mail Slots",
        neighborAttributeCount: 7,
        runCounts: [2, 2, 3, 2, 2],
        attributes: [
          { name: "Slot Orientation", role: "ORGANIZING", confidence: 0.87, runsAgreeing: 5 },
          { name: "Lock Type", role: "COMPARING", confidence: 0.8, runsAgreeing: 4 },
          { name: "Mounting Style", role: "COMPARING", confidence: 0.7, runsAgreeing: 3 },
          { name: "Color", role: "CONFIRMING", confidence: 0.45, runsAgreeing: 1 },
        ],
      },
      {
        name: "Locking Bars",
        nearestNeighbor: "Cabinet Latches",
        neighborAttributeCount: 6,
        runCounts: [2, 1, 2, 2, 2],
        attributes: [
          { name: "Bar Length", role: "ORGANIZING", confidence: 0.9, runsAgreeing: 5 },
          { name: "Lock Type", role: "COMPARING", confidence: 0.81, runsAgreeing: 4 },
          { name: "Material", role: "CONFIRMING", confidence: 0.66, runsAgreeing: 2 },
        ],
      },
    ],
  },
];

/** Minimum confidence per role; an attribute at or above its role's floor is kept. */
export const FLOORS: Record<Role, number> = { ORGANIZING: 0.5, COMPARING: 0.5, CONFIRMING: 0.65 };
