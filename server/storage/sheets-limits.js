// 50k characters/cell and 10M grid cells are Sheets constraints.
// 1.8 MB is our conservative budget, below Google's recommended 2 MB payload.
export const MAX_CELL_CHARACTERS = 50000;
export const MAX_GRID_CELLS = 10000000;
export const MAX_BATCH_BYTES = 1800000;
