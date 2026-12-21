export const clerkNames = ["Edwin", "Mira", "Oswin", "Nessa"];
export const clerkName = (seed: number) => clerkNames[seed & 3]!;
