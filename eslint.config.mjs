import next from "eslint-config-next";

// eslint-config-next ships a flat config array in v16.
const config = [{ ignores: [".next/**", "node_modules/**", "coverage/**", "mobile/**"] }, ...next];

export default config;
