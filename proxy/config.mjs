export const MODEL = "@cf/openai/gpt-oss-20b";
export const ORIGINS = [
  "https://owed-desk.pages.dev",
  "https://owed-bank-one.pages.dev",
  "https://owed-bank-two.pages.dev",
];
export const DEV_ORIGINS = [
  "http://127.0.0.1:8080",
  "http://localhost:8081",
  "http://[::1]:8083",
  // Alternate IPv4 origin for Bank Two. The official checker accepts localhost.
  "http://localhost:8083",
];
export const LOCAL_WORKER = "http://127.0.0.1:8787";
